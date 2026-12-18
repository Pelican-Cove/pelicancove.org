import { afterAll, expect, it } from 'vitest';
import { createClient } from '../src/client.js';
import { ContentRepository } from '../src/content/repository.js';
import { randomUUID } from 'node:crypto';
const client = createClient(process.env.DATABASE_URL!);
const repository = new ContentRepository(client);
afterAll(() => client.$disconnect());
it('never exposes an unpublished entity', async () => {
 const entity = await client.contentEntity.create({ data: { kind: 'page', page: { create: { pageKey: randomUUID() } }, locales: { create: { locale: 'es' } } } });
 expect(await repository.readPublished({ entityId: entity.id, locale: 'es' })).toBeNull();
});
async function published(kind: 'page' | 'post' = 'page', locale: 'en' | 'es' = 'en', title = 'Published', visibility = 'public') {
 const entity = await client.contentEntity.create({ data: { kind, ...(kind === 'page' ? { page: { create: { pageKey: randomUUID() } } } : { post: { create: { subtype: 'news' } } }) } });
 const editor = await client.editorUser.upsert({ where: { authSubject: 'test-editor' }, create: { authSubject: 'test-editor', email: 'test-editor@pelicancove.org', displayName: 'Test', role: 'editor' }, update: {} });
 const version = await client.contentVersion.create({ data: { entityId: entity.id, locale, baseRevision: 0, state: 'published', publishedAt: new Date(), proposedByEditorId: editor.id, rationale: 'fixture', payloadJson: { kind, title, slug: entity.id, visibility, blocks: [] } } });
 await client.contentLocale.create({ data: { entityId: entity.id, locale, revision: 1, slug: entity.id, publishedVersionId: version.id } });
 return { entityId: entity.id, locale, versionId: version.id };
}
it('reads published snapshot, never newer draft or untranslated locale', async () => {
 const target = await published();
 await client.contentVersion.create({ data: { entityId: target.entityId, locale: 'en', baseRevision: 1, proposedByEditorId: (await client.editorUser.findUniqueOrThrow({ where: { authSubject: 'test-editor' } })).id, rationale: 'draft', payloadJson: { title: 'SECRET DRAFT' } } });
 expect(await repository.readPublished(target)).toMatchObject({ title: 'Published', revision: 1, publishedVersionId: target.versionId, payload: { title: 'Published' } });
 expect(await repository.readPublished({ ...target, locale: 'es' })).toBeNull();
});
it('excludes archived entities and snapshot visibility from public reads', async () => {
 const target = await published();
 await client.contentEntity.update({ where: { id: target.entityId }, data: { archivedAt: new Date() } });
 expect(await repository.readPublished(target)).toBeNull();
 const hidden = await published('page', 'en', 'Hidden', 'archived');
 expect(await repository.readPublished(hidden)).toBeNull();
});
it('lists filtered public summaries with bounded opaque pagination and no draft payload', async () => {
 for (let i = 0; i < 3; i++) await published('post', 'es', `Article ${i}`);
 const archived = await published('post', 'es');
 await client.contentEntity.update({ where: { id: archived.entityId }, data: { archivedAt: new Date() } });
 await published('post', 'es', 'Hidden', 'archived');
 await client.contentEntity.create({ data: { kind: 'post', post: { create: { subtype: 'news' } }, locales: { create: { locale: 'es' } } } });
 const first = await repository.listPublished({ kind: 'post', locale: 'es', limit: 2 });
 expect(first.items).toHaveLength(2);
 expect(first.items[0]).toMatchObject({ kind: 'post', locale: 'es', revision: 1 });
 expect(first.items[0]).not.toHaveProperty('payload');
 expect(first.nextCursor).toBeTypeOf('string');
 const second = await repository.listPublished({ kind: 'post', locale: 'es', limit: 2, cursor: first.nextCursor! });
 expect(second.items).toHaveLength(1);
 expect(second.nextCursor).toBeUndefined();
 expect(new Set([...first.items, ...second.items].map(x => x.entityId)).size).toBe(3);
 for (const limit of [0, 51, 1.5, NaN]) await expect(repository.listPublished({ kind: 'page', locale: 'en', limit })).rejects.toThrow('limit');
 await expect(repository.listPublished({ kind: 'page', locale: 'en', limit: 1, cursor: 'invalid' })).rejects.toThrow('cursor');
 await expect(repository.listPublished({ kind: 'page', locale: 'en', limit: 1, cursor: first.nextCursor! })).rejects.toThrow('cursor');
});
it('enforces cross-kind route uniqueness and entity foreign keys', async () => {
 const page = await published(); const post = await published('post');
 await client.contentRoute.create({ data: { locale: 'en', path: '/same', entityId: page.entityId } });
 await expect(client.contentRoute.create({ data: { locale: 'en', path: '/same', entityId: post.entityId } })).rejects.toThrow();
 await expect(client.contentLocale.create({ data: { entityId: randomUUID(), locale: 'en' } })).rejects.toThrow();
 await expect(client.contentLocale.update({ where: { entityId_locale: { entityId: page.entityId, locale: 'en' } }, data: { publishedVersionId: post.versionId } })).rejects.toThrow();
});
it('rejects invalid revisions, mismatched typed identities and redirect dispositions', async () => {
 const target = await published();
 await expect(client.contentLocale.update({ where: { entityId_locale: { entityId: target.entityId, locale: 'en' } }, data: { revision: -1 } })).rejects.toThrow();
 await expect(client.board.create({ data: { entityId: target.entityId, kind: 'page' } })).rejects.toThrow();
 await expect(client.redirect.create({ data: { sourcePath: '/bad', targetPath: null, status: 301, reason: 'test', sourceInventoryRef: 'test' } })).rejects.toThrow();
});
it('keeps snapshot payload and audit immutable', async () => {
 const target = await published();
 await expect(client.contentVersion.update({ where: { id: target.versionId }, data: { rationale: 'rewrite' } })).rejects.toThrow();
 await expect(client.contentVersion.delete({ where: { id: target.versionId } })).rejects.toThrow();
 const audit = await client.adminAuditLog.create({ data: { actorType: 'system', action: 'test', requestId: randomUUID(), outcome: 'ok' } });
 await expect(client.adminAuditLog.update({ where: { id: audit.id }, data: { outcome: 'rewrite' } })).rejects.toThrow();
 await expect(client.adminAuditLog.delete({ where: { id: audit.id } })).rejects.toThrow();
});
it('stores invited Google subject and email without password credentials', async () => {
 const editor = await client.editorUser.create({ data: { authSubject: randomUUID(), email: `${randomUUID()}@pelicancove.org`, displayName: 'Invited', role: 'editor', status: 'invited' } });
 expect(editor.status).toBe('invited');
 expect(editor.enabled).toBe(false);
 expect(editor).not.toHaveProperty('passwordHash');
});