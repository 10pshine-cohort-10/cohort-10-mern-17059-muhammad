import { randomUUID } from 'node:crypto';
import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { createAccessToken } from '../src/utils/tokens.js';
import { createTestUser, removeTestUsers } from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `tags-test-${process.pid}-`;
const app = createApp();
const validContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Tagged note body' }],
    },
  ],
};

let emailCounter = 0;

function nextEmail(): string {
  emailCounter += 1;
  return `${TEST_EMAIL_PREFIX}${Date.now()}-${emailCounter}@example.com`;
}

function auth(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

async function createAuthenticatedUser(): Promise<{ userId: string; token: string }> {
  const user = await createTestUser(nextEmail());

  return { userId: user.id, token: await createAccessToken(user.id) };
}

function createTag(token: string, name: unknown) {
  return request(app).post('/api/v1/tags').set(auth(token)).send({ name });
}

async function createNote(token: string): Promise<{ id: string }> {
  const response = await request(app)
    .post('/api/v1/notes')
    .set(auth(token))
    .send({ title: 'Tagged note', content: validContent })
    .expect(201);

  return response.body.note as { id: string };
}

function expectValidationError(response: request.Response): void {
  expect(response.body.error.code).to.equal('VALIDATION_ERROR');
  expect(response.body.error.details).to.be.an('array').that.is.not.empty;
}

describe('Tags API', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('rejects unauthenticated tag and note-tag requests', async () => {
    const tagId = randomUUID();
    const noteId = randomUUID();
    const requests = [
      () => request(app).post('/api/v1/tags').send({ name: 'Work' }),
      () => request(app).get('/api/v1/tags'),
      () => request(app).patch(`/api/v1/tags/${tagId}`).send({ name: 'Life' }),
      () => request(app).delete(`/api/v1/tags/${tagId}`),
      () => request(app).put(`/api/v1/notes/${noteId}/tags`).send({ tagIds: [] }),
      () => request(app).delete(`/api/v1/notes/${noteId}/tags/${tagId}`),
    ];

    for (const sendRequest of requests) {
      const response = await sendRequest().expect(401);

      expect(response.body.error.code).to.equal('UNAUTHORIZED');
    }
  });

  it('creates, lists, renames, and deletes an owned tag', async () => {
    const user = await createAuthenticatedUser();

    const created = await createTag(user.token, '  Work  ').expect(201);

    expect(created.body).to.have.all.keys('tag');
    expect(created.body.tag).to.have.all.keys('id', 'name', 'createdAt');
    expect(created.body.tag.name).to.equal('Work');
    expect(created.body.tag).to.not.have.property('userId');
    expect(created.body.tag).to.not.have.property('normalizedName');

    const listed = await request(app)
      .get('/api/v1/tags')
      .set(auth(user.token))
      .expect(200);

    expect(listed.body).to.deep.equal({ tags: [created.body.tag] });

    const renamed = await request(app)
      .patch(`/api/v1/tags/${created.body.tag.id as string}`)
      .set(auth(user.token))
      .send({ name: 'Personal' })
      .expect(200);

    expect(renamed.body.tag.id).to.equal(created.body.tag.id);
    expect(renamed.body.tag.name).to.equal('Personal');

    await request(app)
      .delete(`/api/v1/tags/${created.body.tag.id as string}`)
      .set(auth(user.token))
      .expect(204);

    const afterDelete = await request(app)
      .get('/api/v1/tags')
      .set(auth(user.token))
      .expect(200);

    expect(afterDelete.body).to.deep.equal({ tags: [] });
    expect(await prisma.tag.count({ where: { userId: user.userId } })).to.equal(0);
  });

  it('prevents duplicate normalized tag names per user', async () => {
    const user = await createAuthenticatedUser();
    const work = await createTag(user.token, 'Work').expect(201);
    await createTag(user.token, '  work  ').expect(409);

    const duplicate = await createTag(user.token, 'WORK').expect(409);

    expect(duplicate.body.error.code).to.equal('TAG_ALREADY_EXISTS');
    expect(duplicate.body.error.message).to.equal('A tag with that name already exists.');

    const home = await createTag(user.token, 'Home').expect(201);

    const duplicateRename = await request(app)
      .patch(`/api/v1/tags/${home.body.tag.id as string}`)
      .set(auth(user.token))
      .send({ name: 'work' })
      .expect(409);

    expect(duplicateRename.body.error.code).to.equal('TAG_ALREADY_EXISTS');

    const sameName = await request(app)
      .patch(`/api/v1/tags/${work.body.tag.id as string}`)
      .set(auth(user.token))
      .send({ name: ' work ' })
      .expect(200);

    expect(sameName.body.tag.name).to.equal('work');

    await createTag(user.token, 'Café').expect(201);
    await createTag(user.token, 'cafe\u0301').expect(409);
  });

  it('isolates tags between users', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const tag = await createTag(owner.token, 'Private').expect(201);

    const otherList = await request(app)
      .get('/api/v1/tags')
      .set(auth(other.token))
      .expect(200);

    expect(otherList.body).to.deep.equal({ tags: [] });

    await request(app)
      .patch(`/api/v1/tags/${tag.body.tag.id as string}`)
      .set(auth(other.token))
      .send({ name: 'Hijacked' })
      .expect(404);

    await request(app)
      .delete(`/api/v1/tags/${tag.body.tag.id as string}`)
      .set(auth(other.token))
      .expect(404);

    const ownerList = await request(app)
      .get('/api/v1/tags')
      .set(auth(owner.token))
      .expect(200);

    expect(ownerList.body.tags).to.have.lengthOf(1);
    expect(ownerList.body.tags[0].name).to.equal('Private');

    await createTag(other.token, 'Private').expect(201);
  });

  it('assigns, replaces, and removes tags on an owned note', async () => {
    const user = await createAuthenticatedUser();
    const note = await createNote(user.token);
    const alpha = await createTag(user.token, 'Alpha').expect(201);
    const beta = await createTag(user.token, 'Beta').expect(201);

    const assigned = await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(user.token))
      .send({ tagIds: [beta.body.tag.id, alpha.body.tag.id] })
      .expect(200);

    expect(assigned.body).to.have.all.keys('note');
    expect(
      (assigned.body.note.tags as Array<{ name: string }>).map((tag) => tag.name),
    ).to.deep.equal(['Alpha', 'Beta']);

    const fetched = await request(app)
      .get(`/api/v1/notes/${note.id}`)
      .set(auth(user.token))
      .expect(200);

    expect(fetched.body.note.tags).to.deep.equal(assigned.body.note.tags);

    const replaced = await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(user.token))
      .send({ tagIds: [beta.body.tag.id] })
      .expect(200);

    expect(
      (replaced.body.note.tags as Array<{ name: string }>).map((tag) => tag.name),
    ).to.deep.equal(['Beta']);
    expect(
      await prisma.noteTag.count({ where: { noteId: note.id, tagId: alpha.body.tag.id } }),
    ).to.equal(0);

    await request(app)
      .delete(`/api/v1/notes/${note.id}/tags/${beta.body.tag.id as string}`)
      .set(auth(user.token))
      .expect(204);

    const afterRemove = await request(app)
      .get(`/api/v1/notes/${note.id}`)
      .set(auth(user.token))
      .expect(200);

    expect(afterRemove.body.note.tags).to.deep.equal([]);
  });

  it('refreshes a note updatedAt when its tags are assigned or removed', async () => {
    const user = await createAuthenticatedUser();
    const note = await createNote(user.token);
    const tag = await createTag(user.token, 'Fresh').expect(201);
    const oldTimestamp = new Date('2020-01-01T00:00:00.000Z');
    const resetTimestamp = async (): Promise<void> => {
      const reset = await prisma.note.update({
        where: { id: note.id },
        data: { updatedAt: oldTimestamp },
        select: { updatedAt: true },
      });

      expect(reset.updatedAt.toISOString()).to.equal(oldTimestamp.toISOString());
    };

    await resetTimestamp();

    const assigned = await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(user.token))
      .send({ tagIds: [tag.body.tag.id] })
      .expect(200);

    expect(Date.parse(assigned.body.note.updatedAt as string)).to.be.greaterThan(
      oldTimestamp.getTime(),
    );

    await resetTimestamp();

    await request(app)
      .delete(`/api/v1/notes/${note.id}/tags/${tag.body.tag.id as string}`)
      .set(auth(user.token))
      .expect(204);

    const fetched = await request(app)
      .get(`/api/v1/notes/${note.id}`)
      .set(auth(user.token))
      .expect(200);

    expect(Date.parse(fetched.body.note.updatedAt as string)).to.be.greaterThan(
      oldTimestamp.getTime(),
    );
  });

  it('prevents cross-user tag assignment and note access', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const note = await createNote(owner.token);
    const ownerTag = await createTag(owner.token, 'Owner tag').expect(201);
    const otherTag = await createTag(other.token, 'Other tag').expect(201);

    const foreignTag = await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(owner.token))
      .send({ tagIds: [otherTag.body.tag.id] })
      .expect(404);

    expect(foreignTag.body.error.code).to.equal('NOT_FOUND');
    expect(await prisma.noteTag.count({ where: { noteId: note.id } })).to.equal(0);

    await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(other.token))
      .send({ tagIds: [ownerTag.body.tag.id] })
      .expect(404);

    await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(owner.token))
      .send({ tagIds: [randomUUID()] })
      .expect(404);

    await request(app)
      .put(`/api/v1/notes/${randomUUID()}/tags`)
      .set(auth(owner.token))
      .send({ tagIds: [ownerTag.body.tag.id] })
      .expect(404);

    await request(app)
      .delete(`/api/v1/notes/${note.id}/tags/${ownerTag.body.tag.id as string}`)
      .set(auth(other.token))
      .expect(404);

    await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(owner.token))
      .send({ tagIds: ['not-a-uuid'] })
      .expect(400);
  });

  it('validates tag names and IDs', async () => {
    const user = await createAuthenticatedUser();
    const invalidBodies: object[] = [
      {},
      { name: '' },
      { name: '   ' },
      { name: 'x'.repeat(51) },
      { name: 'bad\u0000name' },
      { name: 1 },
      { name: 'Work', userId: randomUUID() },
      { name: 'Work', normalizedName: 'work' },
    ];

    for (const body of invalidBodies) {
      const response = await request(app)
        .post('/api/v1/tags')
        .set(auth(user.token))
        .send(body)
        .expect(400);

      expectValidationError(response);
    }

    const invalidRename = await request(app)
      .patch('/api/v1/tags/not-a-uuid')
      .set(auth(user.token))
      .send({ name: 'Work' })
      .expect(400);

    expectValidationError(invalidRename);

    const invalidAssign = await request(app)
      .put(`/api/v1/notes/${randomUUID()}/tags`)
      .set(auth(user.token))
      .send({ tagIds: 'not-an-array' })
      .expect(400);

    expectValidationError(invalidAssign);
  });

  it('keeps tag deletion scoped to the owning user', async () => {
    const owner = await createAuthenticatedUser();
    const tag = await createTag(owner.token, 'Keep me').expect(201);
    const note = await createNote(owner.token);

    await request(app)
      .put(`/api/v1/notes/${note.id}/tags`)
      .set(auth(owner.token))
      .send({ tagIds: [tag.body.tag.id] })
      .expect(200);

    await request(app)
      .delete(`/api/v1/tags/${tag.body.tag.id as string}`)
      .set(auth(owner.token))
      .expect(204);

    expect(await prisma.noteTag.count({ where: { noteId: note.id } })).to.equal(0);
  });
});
