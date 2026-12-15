import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { createAccessToken } from '../src/utils/tokens.js';
import { createTestUser, removeTestUsers } from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `note-filters-test-${process.pid}-`;
const app = createApp();
const notFoundBody = {
  error: {
    code: 'NOT_FOUND',
    message: 'The requested resource was not found.',
    details: [],
  },
};

let emailCounter = 0;

function nextEmail(): string {
  emailCounter += 1;
  return `${TEST_EMAIL_PREFIX}${Date.now()}-${emailCounter}@example.com`;
}

function auth(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

function contentWithText(text: string) {
  return {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
  };
}

async function createAuthenticatedUser(): Promise<{ userId: string; token: string }> {
  const user = await createTestUser(nextEmail());

  return { userId: user.id, token: await createAccessToken(user.id) };
}

async function createNote(
  token: string,
  title: string,
  text: string,
): Promise<{ id: string; title: string }> {
  const response = await request(app)
    .post('/api/v1/notes')
    .set(auth(token))
    .send({ title, content: contentWithText(text) })
    .expect(201);

  return response.body.note as { id: string; title: string };
}

async function createTag(token: string, name: string): Promise<{ id: string; name: string }> {
  const response = await request(app)
    .post('/api/v1/tags')
    .set(auth(token))
    .send({ name })
    .expect(201);

  return response.body.tag as { id: string; name: string };
}

async function assignTags(token: string, noteId: string, tagIds: string[]): Promise<void> {
  await request(app)
    .put(`/api/v1/notes/${noteId}/tags`)
    .set(auth(token))
    .send({ tagIds })
    .expect(200);
}

function titles(response: request.Response): string[] {
  return (response.body.notes as Array<{ title: string }>).map((note) => note.title);
}

function expectValidationError(response: request.Response): void {
  expect(response.body.error.code).to.equal('VALIDATION_ERROR');
  expect(response.body.error.details).to.be.an('array').that.is.not.empty;
}

describe('Notes search, filters, pin, and archive', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('searches owned note titles and rich-text content', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    await createNote(owner.token, 'Grocery list', 'Milk and eggs');
    await createNote(owner.token, 'Meeting notes', 'Quarterly roadmap');
    await createNote(other.token, 'Grocery secret', 'Milk and eggs');

    const byTitle = await request(app)
      .get('/api/v1/notes')
      .query({ search: 'GROCERY' })
      .set(auth(owner.token))
      .expect(200);

    expect(titles(byTitle)).to.deep.equal(['Grocery list']);

    const byContent = await request(app)
      .get('/api/v1/notes')
      .query({ search: 'roadmap' })
      .set(auth(owner.token))
      .expect(200);

    expect(titles(byContent)).to.deep.equal(['Meeting notes']);

    const bothFields = await request(app)
      .get('/api/v1/notes')
      .query({ search: 'eggs' })
      .set(auth(owner.token))
      .expect(200);

    expect(titles(bothFields)).to.deep.equal(['Grocery list']);
    expect(JSON.stringify(bothFields.body)).to.not.include('Grocery secret');
  });

  it('treats SQL wildcard characters in search as literals', async () => {
    const user = await createAuthenticatedUser();
    await createNote(user.token, 'Budget 100% done', 'Nothing to see');
    await createNote(user.token, 'Budget finished', 'Nothing to see');

    const response = await request(app)
      .get('/api/v1/notes')
      .query({ search: '100%' })
      .set(auth(user.token))
      .expect(200);

    expect(titles(response)).to.deep.equal(['Budget 100% done']);
  });

  it('filters by tag, pinned state, archived state, and combinations', async () => {
    const user = await createAuthenticatedUser();
    const work = await createTag(user.token, 'Work');
    const personal = await createTag(user.token, 'Personal');

    const alpha = await createNote(user.token, 'Alpha', 'apple');
    const beta = await createNote(user.token, 'Beta', 'banana');
    const gamma = await createNote(user.token, 'Gamma', 'apple pie');
    await createNote(user.token, 'Delta', 'desert');

    await assignTags(user.token, alpha.id, [work.id]);
    await assignTags(user.token, beta.id, [work.id]);
    await assignTags(user.token, gamma.id, [personal.id]);

    for (const [noteId, state] of [
      [alpha.id, { isPinned: true }],
      [beta.id, { isArchived: true }],
      [gamma.id, { isPinned: true }],
    ] as const) {
      await request(app)
        .patch(`/api/v1/notes/${noteId}`)
        .set(auth(user.token))
        .send(state)
        .expect(200);
    }

    const byTag = await request(app)
      .get('/api/v1/notes')
      .query({ tagId: work.id })
      .set(auth(user.token))
      .expect(200);

    expect(titles(byTag)).to.have.members(['Alpha', 'Beta']);

    const pinned = await request(app)
      .get('/api/v1/notes')
      .query({ isPinned: 'true' })
      .set(auth(user.token))
      .expect(200);

    expect(titles(pinned)).to.have.members(['Alpha', 'Gamma']);

    const archived = await request(app)
      .get('/api/v1/notes')
      .query({ isArchived: 'true' })
      .set(auth(user.token))
      .expect(200);

    expect(titles(archived)).to.deep.equal(['Beta']);

    const combined = await request(app)
      .get('/api/v1/notes')
      .query({ isPinned: 'true', isArchived: 'false', tagId: work.id })
      .set(auth(user.token))
      .expect(200);

    expect(titles(combined)).to.deep.equal(['Alpha']);

    const searchAndFilter = await request(app)
      .get('/api/v1/notes')
      .query({ search: 'apple', isPinned: 'true' })
      .set(auth(user.token))
      .expect(200);

    expect(titles(searchAndFilter)).to.have.members(['Alpha', 'Gamma']);

    const noMatches = await request(app)
      .get('/api/v1/notes')
      .query({ tagId: personal.id, isArchived: 'true' })
      .set(auth(user.token))
      .expect(200);

    expect(noMatches.body).to.deep.equal({ notes: [] });

    const all = await request(app).get('/api/v1/notes').set(auth(user.token)).expect(200);

    expect(titles(all)).to.have.members(['Alpha', 'Beta', 'Gamma', 'Delta']);
    expect(all.body.notes).to.have.lengthOf(4);
  });

  it('does not expose another user\'s notes through filters', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const ownerTag = await createTag(owner.token, 'Shared name');
    const otherTag = await createTag(other.token, 'Shared name');
    const ownerNote = await createNote(owner.token, 'Owner note', 'owner body');
    const otherNote = await createNote(other.token, 'Other note', 'other body');

    await assignTags(owner.token, ownerNote.id, [ownerTag.id]);
    await assignTags(other.token, otherNote.id, [otherTag.id]);
    await request(app)
      .patch(`/api/v1/notes/${otherNote.id}`)
      .set(auth(other.token))
      .send({ isPinned: true })
      .expect(200);

    const byTag = await request(app)
      .get('/api/v1/notes')
      .query({ tagId: ownerTag.id })
      .set(auth(owner.token))
      .expect(200);

    expect(titles(byTag)).to.deep.equal(['Owner note']);

    const bySearch = await request(app)
      .get('/api/v1/notes')
      .query({ search: 'body' })
      .set(auth(owner.token))
      .expect(200);

    expect(titles(bySearch)).to.deep.equal(['Owner note']);
  });

  it('rejects invalid or unsupported query parameters', async () => {
    const user = await createAuthenticatedUser();
    const queries: Array<Record<string, string>> = [
      { isPinned: 'yes' },
      { isPinned: '1' },
      { isArchived: '' },
      { isArchived: 'false', isPinned: '' },
      { tagId: 'not-a-uuid' },
      { search: 'x'.repeat(201) },
      { unknown: 'value' },
    ];

    for (const query of queries) {
      const response = await request(app)
        .get('/api/v1/notes')
        .query(query)
        .set(auth(user.token))
        .expect(400);

      expectValidationError(response);
    }
  });

  it('pins, unpins, archives, and unarchives while preserving other fields', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const tag = await createTag(owner.token, 'State');
    const note = await createNote(owner.token, 'Stateful note', 'Original body');
    await assignTags(owner.token, note.id, [tag.id]);

    const pinned = await request(app)
      .patch(`/api/v1/notes/${note.id}`)
      .set(auth(owner.token))
      .send({ isPinned: true })
      .expect(200);

    expect(pinned.body.note.isPinned).to.equal(true);
    expect(pinned.body.note.isArchived).to.equal(false);
    expect(pinned.body.note.title).to.equal('Stateful note');
    expect(pinned.body.note.content).to.deep.equal(contentWithText('Original body'));
    expect(pinned.body.note.tags).to.deep.equal([{ id: tag.id, name: 'State' }]);

    const archived = await request(app)
      .patch(`/api/v1/notes/${note.id}`)
      .set(auth(owner.token))
      .send({ isArchived: true })
      .expect(200);

    expect(archived.body.note.isPinned).to.equal(true);
    expect(archived.body.note.isArchived).to.equal(true);

    const bothTrue = await request(app)
      .get('/api/v1/notes')
      .query({ isPinned: 'true', isArchived: 'true' })
      .set(auth(owner.token))
      .expect(200);

    expect(titles(bothTrue)).to.deep.equal(['Stateful note']);

    const restored = await request(app)
      .patch(`/api/v1/notes/${note.id}`)
      .set(auth(owner.token))
      .send({ isPinned: false, isArchived: false })
      .expect(200);

    expect(restored.body.note.isPinned).to.equal(false);
    expect(restored.body.note.isArchived).to.equal(false);

    const foreign = await request(app)
      .patch(`/api/v1/notes/${note.id}`)
      .set(auth(other.token))
      .send({ isPinned: true })
      .expect(404);

    expect(foreign.body).to.deep.equal(notFoundBody);

    const stored = await prisma.note.findUnique({
      where: { id: note.id },
      select: { isPinned: true, isArchived: true },
    });

    expect(stored).to.deep.equal({ isPinned: false, isArchived: false });

    for (const body of [{ isPinned: 'true' }, { isArchived: 1 }]) {
      const response = await request(app)
        .patch(`/api/v1/notes/${note.id}`)
        .set(auth(owner.token))
        .send(body)
        .expect(400);

      expectValidationError(response);
    }
  });
});
