import { randomUUID } from 'node:crypto';
import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { createNoteRepository } from '../src/repositories/note.repository.js';
import type { TiptapDocument } from '../src/types/note.js';
import { createAccessToken } from '../src/utils/tokens.js';
import type { ImportNotesInput } from '../src/validators/import.validator.js';
import { createTestUser, removeTestUsers } from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `import-export-test-${process.pid}-`;
const app = createApp();
const validContent: TiptapDocument = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Imported heading' }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Imported body', marks: [{ type: 'italic' }] }],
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

async function createNote(
  token: string,
  title: string,
  content: unknown = validContent,
): Promise<{ id: string }> {
  const response = await request(app)
    .post('/api/v1/notes')
    .set(auth(token))
    .send({ title, content })
    .expect(201);

  return response.body.note as { id: string };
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

function validImportNote(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Imported note',
    content: validContent,
    isPinned: false,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    tags: ['Imported tag'],
    ...overrides,
  };
}

function validImportDocument(overrides: Record<string, unknown> = {}) {
  return {
    format: 'notes-app-export',
    version: 1,
    exportedAt: '2026-01-03T00:00:00.000Z',
    notes: [validImportNote()],
    ...overrides,
  };
}

function createClientFailingOnNoteCreate(failOn: number): PrismaClient {
  let noteCreates = 0;

  return new Proxy(prisma, {
    get(target, property, receiver) {
      if (property === '$transaction') {
        return (
          callback: (tx: Prisma.TransactionClient) => Promise<unknown>,
          options?: { maxWait?: number; timeout?: number },
        ) =>
          target.$transaction(async (tx) => {
            const wrapped = new Proxy(tx, {
              get(txTarget, txProperty, txReceiver) {
                if (txProperty === 'note') {
                  const noteDelegate = txTarget.note;

                  return new Proxy(noteDelegate, {
                    get(noteTarget, noteProperty, noteReceiver) {
                      if (noteProperty === 'create') {
                        return async (...args: unknown[]) => {
                          noteCreates += 1;

                          if (noteCreates === failOn) {
                            throw new Error('forced import failure');
                          }

                          const create = noteTarget.create as (
                            ...createArgs: unknown[]
                          ) => unknown;

                          return create.apply(noteTarget, args);
                        };
                      }

                      return Reflect.get(noteTarget, noteProperty, noteReceiver);
                    },
                  });
                }

                return Reflect.get(txTarget, txProperty, txReceiver);
              },
            });

            return callback(wrapped);
          }, options);
      }

      return Reflect.get(target, property, receiver);
    },
  });
}

describe('Notes import and export', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('rejects unauthenticated export and import requests', async () => {
    const exportResponse = await request(app).get('/api/v1/notes/export').expect(401);
    const importResponse = await request(app)
      .post('/api/v1/notes/import')
      .send(validImportDocument())
      .expect(401);

    expect(exportResponse.body.error.code).to.equal('UNAUTHORIZED');
    expect(importResponse.body.error.code).to.equal('UNAUTHORIZED');
  });

  it('exports only the authenticated user\'s notes with metadata and tags', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const tag = await createTag(owner.token, 'Exported tag');
    const note = await createNote(owner.token, 'Owner export');
    await assignTags(owner.token, note.id, [tag.id]);
    await request(app)
      .patch(`/api/v1/notes/${note.id}`)
      .set(auth(owner.token))
      .send({ isPinned: true, isArchived: true })
      .expect(200);
    await createNote(other.token, 'Other user export');

    const response = await request(app)
      .get('/api/v1/notes/export')
      .set(auth(owner.token))
      .expect(200);

    expect(response.body).to.have.all.keys('format', 'version', 'exportedAt', 'notes');
    expect(response.body.format).to.equal('notes-app-export');
    expect(response.body.version).to.equal(1);
    expect(Number.isNaN(Date.parse(response.body.exportedAt as string))).to.equal(false);
    expect(response.body.notes).to.have.lengthOf(1);
    expect(response.body.notes[0]).to.have.all.keys(
      'title',
      'content',
      'isPinned',
      'isArchived',
      'createdAt',
      'updatedAt',
      'tags',
    );
    expect(response.body.notes[0].title).to.equal('Owner export');
    expect(response.body.notes[0].content).to.deep.equal(validContent);
    expect(response.body.notes[0].isPinned).to.equal(true);
    expect(response.body.notes[0].isArchived).to.equal(true);
    expect(response.body.notes[0].tags).to.deep.equal(['Exported tag']);
    expect(JSON.stringify(response.body)).to.not.include('Other user export');
    expect(JSON.stringify(response.body)).to.not.include('userId');
  });

  it('imports a document, reassigns ownership, reuses tags, and preserves metadata', async () => {
    const owner = await createAuthenticatedUser();
    const other = await createAuthenticatedUser();
    const ownerTag = await createTag(owner.token, 'Shared tag');
    const note = await createNote(owner.token, 'Export me');
    await assignTags(owner.token, note.id, [ownerTag.id]);
    await request(app)
      .patch(`/api/v1/notes/${note.id}`)
      .set(auth(owner.token))
      .send({ isPinned: true, isArchived: true })
      .expect(200);

    const exported = await request(app)
      .get('/api/v1/notes/export')
      .set(auth(owner.token))
      .expect(200);
    const exportedNote = exported.body.notes[0] as Record<string, unknown>;

    await createTag(other.token, 'shared tag');

    const imported = await request(app)
      .post('/api/v1/notes/import')
      .set(auth(other.token))
      .send(exported.body)
      .expect(201);

    expect(imported.body).to.deep.equal({
      summary: { notesImported: 1, tagsCreated: 0, tagsReused: 1 },
    });

    const listed = await request(app)
      .get('/api/v1/notes')
      .set(auth(other.token))
      .expect(200);

    const importedTag = await prisma.tag.findFirstOrThrow({
      where: { userId: other.userId, normalizedName: 'shared tag' },
      select: { id: true },
    });

    expect(listed.body.notes).to.have.lengthOf(1);
    expect(listed.body.notes[0].title).to.equal(exportedNote.title);
    expect(listed.body.notes[0].content).to.deep.equal(exportedNote.content);
    expect(listed.body.notes[0].isPinned).to.equal(true);
    expect(listed.body.notes[0].isArchived).to.equal(true);
    expect(listed.body.notes[0].createdAt).to.equal(exportedNote.createdAt);
    expect(listed.body.notes[0].updatedAt).to.equal(exportedNote.updatedAt);
    expect(listed.body.notes[0].tags).to.deep.equal([
      { id: importedTag.id, name: 'shared tag' },
    ]);

    const stored = await prisma.note.findUnique({
      where: { id: listed.body.notes[0].id as string },
      select: { userId: true },
    });

    expect(stored).to.deep.equal({ userId: other.userId });
    expect(await prisma.note.count({ where: { userId: owner.userId } })).to.equal(1);

    const importedAgain = await request(app)
      .post('/api/v1/notes/import')
      .set(auth(other.token))
      .send(exported.body)
      .expect(201);

    expect(importedAgain.body.summary).to.deep.equal({
      notesImported: 1,
      tagsCreated: 0,
      tagsReused: 1,
    });

    const afterSecondImport = await request(app)
      .get('/api/v1/notes')
      .set(auth(other.token))
      .expect(200);

    expect(afterSecondImport.body.notes).to.have.lengthOf(2);
    expect(await prisma.tag.count({ where: { userId: other.userId } })).to.equal(1);
  });

  it('creates missing tags during import', async () => {
    const user = await createAuthenticatedUser();

    const response = await request(app)
      .post('/api/v1/notes/import')
      .set(auth(user.token))
      .send(
        validImportDocument({
          notes: [
            validImportNote({ tags: ['New tag', 'Another tag'] }),
            validImportNote({ title: 'Second note', tags: ['new tag'] }),
          ],
        }),
      )
      .expect(201);

    expect(response.body.summary).to.deep.equal({
      notesImported: 2,
      tagsCreated: 2,
      tagsReused: 0,
    });
    expect(await prisma.tag.count({ where: { userId: user.userId } })).to.equal(2);
    expect(await prisma.note.count({ where: { userId: user.userId } })).to.equal(2);
  });

  it('rejects malformed or unsupported import documents without importing anything', async () => {
    const user = await createAuthenticatedUser();
    const base = validImportDocument();
    const invalidPayloads: object[] = [
      {},
      validImportDocument({ format: 'unknown-format' }),
      validImportDocument({ version: 2 }),
      validImportDocument({ userId: randomUUID() }),
      validImportDocument({ notes: 'not-an-array' }),
      validImportDocument({ notes: [validImportNote({ title: '   ' })] }),
      validImportDocument({ notes: [validImportNote({ title: 'x'.repeat(201) })] }),
      validImportDocument({ notes: [validImportNote({ content: { type: 'paragraph' } })] }),
      validImportDocument({ notes: [validImportNote({ content: { type: 'doc', extra: true } })] }),
      validImportDocument({ notes: [validImportNote({ id: randomUUID() })] }),
      validImportDocument({ notes: [validImportNote({ userId: randomUUID() })] }),
      validImportDocument({ notes: [validImportNote({ isPinned: 'true' })] }),
      validImportDocument({ notes: [validImportNote({ isArchived: 1 })] }),
      validImportDocument({ notes: [validImportNote({ createdAt: 'not-a-date' })] }),
      validImportDocument({ notes: [validImportNote({ tags: [1] })] }),
      validImportDocument({ notes: [validImportNote({ tags: Array.from({ length: 51 }, (_, i) => `tag-${i}`) })] }),
      { ...base, notes: Array.from({ length: 501 }, (_, i) => validImportNote({ title: `Note ${i}` })) },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post('/api/v1/notes/import')
        .set(auth(user.token))
        .send(payload)
        .expect(400);

      expect(response.body.error.code).to.equal('VALIDATION_ERROR');
      expect(response.body.error.details).to.be.an('array').that.is.not.empty;
    }

    expect(await prisma.note.count({ where: { userId: user.userId } })).to.equal(0);
    expect(await prisma.tag.count({ where: { userId: user.userId } })).to.equal(0);
  });

  it('rolls back the whole import when a database write fails', async () => {
    const user = await createAuthenticatedUser();
    const repository = createNoteRepository(createClientFailingOnNoteCreate(2));
    const importInput: ImportNotesInput = {
      notes: [
        {
          title: 'First imported note',
          content: validContent,
          isPinned: false,
          isArchived: false,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
          tags: ['Rollback tag'],
        },
        {
          title: 'Second imported note',
          content: validContent,
          isPinned: false,
          isArchived: false,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
          tags: ['Rollback tag'],
        },
      ],
    };

    let failure: unknown;

    try {
      await repository.importNotes(user.userId, importInput);
    } catch (error) {
      failure = error;
    }

    expect(failure).to.be.instanceOf(Error);
    expect((failure as Error).message).to.equal('forced import failure');
    expect(await prisma.note.count({ where: { userId: user.userId } })).to.equal(0);
    expect(await prisma.tag.count({ where: { userId: user.userId } })).to.equal(0);
  });
});
