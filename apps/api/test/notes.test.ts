import { randomUUID } from 'node:crypto';
import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { createAccessToken } from '../src/utils/tokens.js';
import { createTestUser, removeTestUsers } from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `notes-test-${process.pid}-`;
const app = createApp();
const unauthorizedBody = {
  error: {
    code: 'UNAUTHORIZED',
    message: 'Authentication is required.',
    details: [],
  },
};
const notFoundBody = {
  error: {
    code: 'NOT_FOUND',
    message: 'The requested resource was not found.',
    details: [],
  },
};
const validContent = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 2, textAlign: 'left' },
      content: [{ type: 'text', text: 'Meeting notes' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Discuss ' },
        {
          type: 'text',
          text: 'the roadmap',
          marks: [
            { type: 'bold' },
            { type: 'link', attrs: { href: 'https://example.com' } },
          ],
        },
      ],
    },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'First item' }],
            },
          ],
        },
      ],
    },
  ],
};
const updatedContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Updated body', marks: [{ type: 'italic' }] }],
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

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

async function createAuthenticatedUser(): Promise<{ userId: string; token: string }> {
  const user = await createTestUser(nextEmail());
  const token = await createAccessToken(user.id);

  return { userId: user.id, token };
}

function createNote(token: string, body: Record<string, unknown> = {
  title: 'My note',
  content: validContent,
}) {
  return request(app).post('/api/v1/notes').set(auth(token)).send(body);
}

function expectValidationError(response: request.Response, field: string): void {
  expect(response.body.error.code).to.equal('VALIDATION_ERROR');
  expect(response.body.error.message).to.equal('Please check the submitted information.');
  expect(response.body.error.details).to.be.an('array').that.is.not.empty;

  if (field !== '') {
    const fields = (response.body.error.details as Array<{ field: string }>).map(
      (detail) => detail.field,
    );
    expect(fields).to.include(field);
  }
}

describe('Notes API', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('rejects unauthenticated requests to every notes endpoint', async () => {
    const noteId = randomUUID();
    const requests = [
      () => request(app).post('/api/v1/notes').send({ title: 'x', content: validContent }),
      () => request(app).get('/api/v1/notes'),
      () => request(app).get(`/api/v1/notes/${noteId}`),
      () => request(app).patch(`/api/v1/notes/${noteId}`).send({ title: 'x' }),
      () => request(app).delete(`/api/v1/notes/${noteId}`),
    ];

    for (const sendRequest of requests) {
      const response = await sendRequest().expect(401);

      expect(response.body).to.deep.equal(unauthorizedBody);
    }
  });

  it('creates a note owned by the authenticated user', async () => {
    const user = await createAuthenticatedUser();

    const response = await createNote(user.token, {
      title: '  Meeting notes  ',
      content: validContent,
    }).expect(201);

    expect(response.body).to.have.all.keys('note');
    expect(response.body.note).to.have.all.keys(
      'id',
      'title',
      'content',
      'isPinned',
      'isArchived',
      'createdAt',
      'updatedAt',
      'tags',
    );
    expect(response.body.note.title).to.equal('Meeting notes');
    expect(response.body.note.content).to.deep.equal(validContent);
    expect(response.body.note.isPinned).to.equal(false);
    expect(response.body.note.isArchived).to.equal(false);
    expect(response.body.note.tags).to.deep.equal([]);
    expect(response.body.note).to.not.have.property('userId');
    expect(response.body.note.id).to.be.a('string');
    expect(Number.isNaN(Date.parse(response.body.note.createdAt))).to.equal(false);
    expect(Number.isNaN(Date.parse(response.body.note.updatedAt))).to.equal(false);

    const stored = await prisma.note.findUnique({
      where: { id: response.body.note.id as string },
      select: { id: true, userId: true },
    });

    expect(stored).to.deep.equal({ id: response.body.note.id, userId: user.userId });
  });

  it('lists only the authenticated user\'s notes, most recently updated first', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const first = await createNote(owner.token, {
      title: 'First',
      content: validContent,
    }).expect(201);
    await createNote(other.token, { title: 'Other user note', content: validContent }).expect(201);
    await createNote(owner.token, { title: 'Second', content: validContent }).expect(201);

    await delay(10);
    await request(app)
      .patch(`/api/v1/notes/${first.body.note.id as string}`)
      .set(auth(owner.token))
      .send({ title: 'First updated' })
      .expect(200);

    const response = await request(app).get('/api/v1/notes').set(auth(owner.token)).expect(200);

    expect(response.body).to.have.all.keys('notes');
    expect(response.body.notes).to.be.an('array').with.lengthOf(2);
    expect(response.body.notes[0].id).to.equal(first.body.note.id);
    expect(
      (response.body.notes as Array<{ title: string }>).map((note) => note.title),
    ).to.have.members(['First updated', 'Second']);
    expect(JSON.stringify(response.body)).to.not.include('Other user note');
  });

  it('retrieves a single owned note', async () => {
    const user = await createAuthenticatedUser();
    const created = await createNote(user.token).expect(201);

    const response = await request(app)
      .get(`/api/v1/notes/${created.body.note.id as string}`)
      .set(auth(user.token))
      .expect(200);

    expect(response.body).to.deep.equal({ note: created.body.note });
    expect(response.headers['cache-control']).to.equal('no-store');
  });

  it('returns 404 instead of another user\'s note', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const created = await createNote(owner.token).expect(201);

    const response = await request(app)
      .get(`/api/v1/notes/${created.body.note.id as string}`)
      .set(auth(other.token))
      .expect(404);

    expect(response.body).to.deep.equal(notFoundBody);
  });

  it('returns 404 for a note that does not exist', async () => {
    const user = await createAuthenticatedUser();

    const response = await request(app)
      .get(`/api/v1/notes/${randomUUID()}`)
      .set(auth(user.token))
      .expect(404);

    expect(response.body).to.deep.equal(notFoundBody);
  });

  it('updates an owned note and refreshes the updated timestamp', async () => {
    const user = await createAuthenticatedUser();
    const created = await createNote(user.token).expect(201);
    const noteId = created.body.note.id as string;

    await delay(10);

    const response = await request(app)
      .patch(`/api/v1/notes/${noteId}`)
      .set(auth(user.token))
      .send({ title: 'Updated title', content: updatedContent })
      .expect(200);

    expect(response.body).to.have.all.keys('note');
    expect(response.body.note.id).to.equal(noteId);
    expect(response.body.note.title).to.equal('Updated title');
    expect(response.body.note.content).to.deep.equal(updatedContent);
    expect(response.body.note.isPinned).to.equal(false);
    expect(response.body.note.isArchived).to.equal(false);
    expect(response.body.note).to.not.have.property('userId');
    expect(Date.parse(response.body.note.updatedAt)).to.be.greaterThan(
      Date.parse(created.body.note.updatedAt),
    );

    const stored = await prisma.note.findUnique({
      where: { id: noteId },
      select: { title: true, content: true },
    });

    expect(stored).to.deep.equal({ title: 'Updated title', content: updatedContent });
  });

  it('supports partial title and content updates', async () => {
    const user = await createAuthenticatedUser();
    const created = await createNote(user.token).expect(201);
    const noteId = created.body.note.id as string;

    const titleOnly = await request(app)
      .patch(`/api/v1/notes/${noteId}`)
      .set(auth(user.token))
      .send({ title: 'Title only' })
      .expect(200);

    expect(titleOnly.body.note.title).to.equal('Title only');
    expect(titleOnly.body.note.content).to.deep.equal(validContent);

    const contentOnly = await request(app)
      .patch(`/api/v1/notes/${noteId}`)
      .set(auth(user.token))
      .send({ content: updatedContent })
      .expect(200);

    expect(contentOnly.body.note.title).to.equal('Title only');
    expect(contentOnly.body.note.content).to.deep.equal(updatedContent);
  });

  it('does not allow updating another user\'s note', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const created = await createNote(owner.token).expect(201);
    const noteId = created.body.note.id as string;

    const response = await request(app)
      .patch(`/api/v1/notes/${noteId}`)
      .set(auth(other.token))
      .send({ title: 'Hijacked' })
      .expect(404);

    expect(response.body).to.deep.equal(notFoundBody);

    const stored = await prisma.note.findUnique({
      where: { id: noteId },
      select: { title: true },
    });

    expect(stored?.title).to.equal('My note');
  });

  it('deletes an owned note', async () => {
    const user = await createAuthenticatedUser();
    const created = await createNote(user.token).expect(201);
    const noteId = created.body.note.id as string;

    const response = await request(app)
      .delete(`/api/v1/notes/${noteId}`)
      .set(auth(user.token))
      .expect(204);

    expect(response.text).to.equal('');
    expect(await prisma.note.findUnique({ where: { id: noteId } })).to.equal(null);

    const missing = await request(app)
      .get(`/api/v1/notes/${noteId}`)
      .set(auth(user.token))
      .expect(404);

    expect(missing.body).to.deep.equal(notFoundBody);
  });

  it('does not allow deleting another user\'s note', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const created = await createNote(owner.token).expect(201);
    const noteId = created.body.note.id as string;

    const response = await request(app)
      .delete(`/api/v1/notes/${noteId}`)
      .set(auth(other.token))
      .expect(404);

    expect(response.body).to.deep.equal(notFoundBody);
    expect(await prisma.note.findUnique({ where: { id: noteId } })).to.not.equal(null);
  });

  it('rejects invalid note IDs', async () => {
    const user = await createAuthenticatedUser();
    const invalidId = 'not-a-uuid';

    const getResponse = await request(app)
      .get(`/api/v1/notes/${invalidId}`)
      .set(auth(user.token))
      .expect(400);
    expectValidationError(getResponse, 'id');

    const patchResponse = await request(app)
      .patch(`/api/v1/notes/${invalidId}`)
      .set(auth(user.token))
      .send({ title: 'x' })
      .expect(400);
    expectValidationError(patchResponse, 'id');

    const deleteResponse = await request(app)
      .delete(`/api/v1/notes/${invalidId}`)
      .set(auth(user.token))
      .expect(400);
    expectValidationError(deleteResponse, 'id');
  });

  it('rejects invalid create payloads and client-controlled internal fields', async () => {
    const user = await createAuthenticatedUser();
    const otherId = randomUUID();
    const payloads: Array<Record<string, unknown>> = [
      {},
      { title: '   ', content: validContent },
      { title: 'x'.repeat(201), content: validContent },
      { title: 'Missing content' },
      { title: 'Bad content', content: null },
      { title: 'Client owner', content: validContent, userId: otherId },
      { title: 'Client id', content: validContent, id: randomUUID() },
      {
        title: 'Client timestamp',
        content: validContent,
        createdAt: '2020-01-01T00:00:00.000Z',
      },
    ];

    for (const payload of payloads) {
      const response = await createNote(user.token, payload).expect(400);

      expect(response.body.error.code).to.equal('VALIDATION_ERROR');
    }

    expect(await prisma.note.count({ where: { userId: user.userId } })).to.equal(0);
  });

  it('rejects invalid update payloads and client-controlled internal fields', async () => {
    const user = await createAuthenticatedUser();
    const created = await createNote(user.token).expect(201);
    const noteId = created.body.note.id as string;
    const payloads: Array<Record<string, unknown>> = [
      {},
      { title: '   ' },
      { userId: randomUUID() },
      { id: randomUUID() },
      { updatedAt: '2020-01-01T00:00:00.000Z' },
      { unknown: true },
    ];

    for (const payload of payloads) {
      const response = await request(app)
        .patch(`/api/v1/notes/${noteId}`)
        .set(auth(user.token))
        .send(payload)
        .expect(400);

      expect(response.body.error.code).to.equal('VALIDATION_ERROR');
    }

    const stored = await prisma.note.findUnique({
      where: { id: noteId },
      select: { title: true, content: true },
    });

    expect(stored).to.deep.equal({ title: 'My note', content: validContent });
  });

  it('rejects malformed or oversized Tiptap content', async () => {
    const user = await createAuthenticatedUser();
    const invalidContents: unknown[] = [
      null,
      [],
      {},
      { type: 'paragraph', content: [] },
      { type: 'doc', content: 'not-an-array' },
      { type: 'doc', content: [{ type: 'text' }] },
      { type: 'doc', content: [{ type: 'paragraph', text: 'not a text node' }] },
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'ok', content: [] }],
          },
        ],
      },
      { type: 'doc', content: [{ type: 'paragraph', extraneous: true }] },
      { type: 'doc', extra: true },
      { type: 'doc', content: [{ type: '1invalid' }] },
      { type: 'doc', content: [{ type: 'paragraph', attrs: [] }] },
      { type: 'doc', content: [{ type: 'text', text: 'x', marks: {} }] },
      { type: 'doc', content: [{ type: 'text', text: 'x', marks: [{}] }] },
      { type: 'doc', content: [{ type: 'text', text: 'x'.repeat(200_001) }] },
      {
        type: 'doc',
        content: [
          { type: 'paragraph', attrs: { large: 'x'.repeat(300_000) } },
        ],
      },
    ];

    for (const content of invalidContents) {
      const response = await createNote(user.token, {
        title: 'Invalid content',
        content,
      }).expect(400);

      expectValidationError(response, 'content');
    }

    expect(await prisma.note.count({ where: { userId: user.userId } })).to.equal(0);
  });
});
