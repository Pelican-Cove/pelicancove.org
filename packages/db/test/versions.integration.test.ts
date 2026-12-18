import { afterAll, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient } from '../src/client.js';
import { VersionService } from '../src/versions/service.js';
import { ContentRepository } from '../src/content/repository.js';
const client = createClient(process.env.DATABASE_URL!);
const service = new VersionService(client);
const publicContent = new ContentRepository(client);
afterAll(() => client.$disconnect());
async function fixture() {
 const editor = await client.editorUser.create({ data: { authSubject: randomUUID(), email: `${randomUUID()}@pelicancove.org`, displayName: 'Editor', role: 'editor', status: 'active', enabled: true } });
 const actor = { editorId: editor.id, capabilities: ['content:read', 'content:propose', 'content:publish'], requestId: randomUUID() };
 const entity = await client.contentEntity.create({ data: { kind: 'page', page: { create: { pageKey: randomUUID() } }, locales: { create: { locale: 'en' } } } });
 const target = { entityId: entity.id, locale: 'en' as const };
 const replacement = { kind: 'page' as const, title: 'First', slug: randomUUID(), visibility: 'public' as const, blocks: [] };
 return { actor, target, replacement };
}
async function draft(f: Awaited<ReturnType<typeof fixture>>, expectedRevision = 0, title = 'First') {
 return service.proposeDraft({ ...f.target, expectedRevision, replacement: { ...f.replacement, title }, rationale: 'Reviewed', operationKey: randomUUID() }, f.actor);
}
async function publish(ref: { draftId: string; baseRevision: number }, actor: Awaited<ReturnType<typeof fixture>>['actor']) {
 const preview = await service.previewDraft({ draftId: ref.draftId }, actor);
 return service.publishVersion({ draftId: ref.draftId, expectedRevision: ref.baseRevision, previewDigest: preview.digest }, actor);
}
it('previews field differences and publishes snapshot, route and audit atomically', async () => {
 const f = await fixture(); const ref = await draft(f);
 const preview = await service.previewDraft(ref, f.actor);
 expect(preview).toMatchObject({ before: null, after: f.replacement, canonicalPath: `/en/${f.replacement.slug}` });
 expect(preview.digest).toMatch(/^[a-f0-9]{64}$/);
 expect(preview.changes).toContainEqual({ path: '/title', before: null, after: 'First' });
 await expect(service.publishVersion({ draftId: ref.draftId, expectedRevision: 0, previewDigest: 'wrong' }, f.actor)).rejects.toMatchObject({ code: 'CONFLICT' });
 const result = await publish(ref, f.actor);
 expect(result).toMatchObject({ ...f.target, versionId: ref.draftId, revision: 1 });
 expect(await publicContent.readPublished(f.target)).toMatchObject({ title: 'First', revision: 1 });
 expect(await client.contentRoute.findUnique({ where: { locale_path: { locale: 'en', path: `/${f.replacement.slug}` } } })).toMatchObject({ entityId: f.target.entityId });
 expect(await client.adminAuditLog.count({ where: { versionId: ref.draftId, action: 'publish' } })).toBe(1);
});
it('deduplicates identical operation retries and rejects key reuse for changed input', async () => {
 const f = await fixture(); const input = { ...f.target, expectedRevision: 0, replacement: f.replacement, rationale: 'Retry', operationKey: randomUUID() };
 const refs = await Promise.all([service.proposeDraft(input, f.actor), service.proposeDraft(input, f.actor)]);
 expect(refs[0]).toEqual(refs[1]);
 await expect(service.proposeDraft({ ...input, rationale: 'Changed' }, f.actor)).rejects.toMatchObject({ code: 'CONFLICT' });
 expect(await client.adminAuditLog.count({ where: { versionId: refs[0]!.draftId, action: 'draft' } })).toBe(1);
});
it('revert creates reversal draft and explicit publication advances to revision three', async () => {
 const f = await fixture(); const first = await draft(f); await publish(first, f.actor);
 const second = await draft(f, 1, 'Second'); await publish(second, f.actor);
 const reversal = await service.proposeRevert({ ...f.target, sourceVersionId: first.draftId, expectedRevision: 2, rationale: 'Undo', operationKey: randomUUID() }, f.actor);
 expect(await publicContent.readPublished(f.target)).toMatchObject({ title: 'Second', revision: 2 });
 expect(reversal.draftId).not.toBe(first.draftId);
 const preview = await service.previewDraft(reversal, f.actor);
 expect(preview.changes).toContainEqual({ path: '/title', before: 'Second', after: 'First' });
 await publish(reversal, f.actor);
 expect(await publicContent.readPublished(f.target)).toMatchObject({ title: 'First', revision: 3, publishedVersionId: reversal.draftId });
 expect(await client.contentVersion.findUniqueOrThrow({ where: { id: first.draftId } })).toMatchObject({ state: 'superseded', payloadJson: f.replacement });
 const other = await fixture();
 await expect(service.proposeRevert({ ...other.target, sourceVersionId: first.draftId, expectedRevision: 0, rationale: 'Wrong target', operationKey: randomUUID() }, other.actor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
it('creates new unpublished identity at revision zero and deduplicates create retries', async () => {
 const f = await fixture();
 const input = { kind: 'page' as const, locale: 'en' as const, replacement: f.replacement, rationale: 'New page', operationKey: randomUUID() };
 const ref = await service.proposeCreate(input, f.actor);
 expect(await service.proposeCreate(input, f.actor)).toEqual(ref);
 const version = await client.contentVersion.findUniqueOrThrow({ where: { id: ref.draftId } });
 expect(await publicContent.readPublished({ entityId: version.entityId, locale: 'en' })).toBeNull();
 await publish(ref, f.actor);
 expect(await publicContent.readPublished({ entityId: version.entityId, locale: 'en' })).toMatchObject({ revision: 1 });
});
it('creates immutable drafts at revision zero without exposing them publicly', async () => {
 const f = await fixture();
 const ref = await service.proposeDraft({ ...f.target, expectedRevision: 0, replacement: f.replacement, rationale: 'Reviewed proposal', operationKey: randomUUID() }, f.actor);
 expect(ref.baseRevision).toBe(0);
 expect(await publicContent.readPublished(f.target)).toBeNull();
 const stored = await client.contentVersion.findUniqueOrThrow({ where: { id: ref.draftId } });
 expect(stored).toMatchObject({ state: 'draft', schemaVersion: 1, proposedByEditorId: f.actor.editorId, rationale: 'Reviewed proposal', payloadJson: f.replacement });
 await expect(client.contentVersion.update({ where: { id: ref.draftId }, data: { payloadJson: {} } })).rejects.toThrow();
});
it('two racing publications commit exactly one and reject stale draft bases', async () => {
 const f = await fixture(); await publish(await draft(f), f.actor);
 const first = await draft(f, 1, 'A'); const second = await draft(f, 1, 'B');
 const previews = await Promise.all([service.previewDraft(first, f.actor), service.previewDraft(second, f.actor)]);
 const results = await Promise.allSettled([first, second].map((ref, i) => service.publishVersion({ draftId: ref.draftId, expectedRevision: 1, previewDigest: previews[i]!.digest }, f.actor)));
 expect(results.filter(x => x.status === 'fulfilled')).toHaveLength(1);
 expect(results.filter(x => x.status === 'rejected')).toMatchObject([{ reason: { code: 'CONFLICT' } }]);
 expect(await publicContent.readPublished(f.target)).toMatchObject({ revision: 2 });
 await expect(draft(f, 1)).rejects.toMatchObject({ code: 'CONFLICT' });
 const loser = results[0]!.status === 'rejected' ? first : second;
 await expect(service.previewDraft(loser, f.actor)).rejects.toMatchObject({ code: 'CONFLICT' });
});
it('route conflicts roll back snapshot state, pointer, revision and audit', async () => {
 const f = await fixture(); await publish(await draft(f), f.actor);
 const other = await fixture(); await publish(await draft(other), other.actor);
 await client.redirect.create({ data: { sourcePath: `/en/${f.replacement.slug}`, targetPath: `/en/${other.replacement.slug}`, status: 301, reason: 'Reviewed', sourceInventoryRef: 'test' } });
 const ref = await service.proposeDraft({ ...f.target, expectedRevision: 1, replacement: { ...f.replacement, slug: other.replacement.slug }, rationale: 'Collision', operationKey: randomUUID() }, f.actor);
 await expect(publish(ref, f.actor)).rejects.toMatchObject({ code: 'CONFLICT' });
 expect(await publicContent.readPublished(f.target)).toMatchObject({ revision: 1, slug: f.replacement.slug });
 expect(await client.contentVersion.findUniqueOrThrow({ where: { id: ref.draftId } })).toMatchObject({ state: 'draft', publishedAt: null });
 expect(await client.adminAuditLog.count({ where: { versionId: ref.draftId, action: 'publish' } })).toBe(0);
});
it('audit insertion failure rolls back publication completely', async () => {
 const f = await fixture(); const ref = await draft(f);
 await client.$executeRawUnsafe(`CREATE FUNCTION reject_test_publication() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'publish' THEN RAISE EXCEPTION 'test audit failure'; END IF; RETURN NEW; END $$`);
 await client.$executeRawUnsafe('CREATE TRIGGER reject_test_publication BEFORE INSERT ON admin_audit_log FOR EACH ROW EXECUTE FUNCTION reject_test_publication()');
 try { await expect(publish(ref, f.actor)).rejects.toThrow('test audit failure'); }
 finally {
  await client.$executeRawUnsafe('DROP TRIGGER reject_test_publication ON admin_audit_log');
  await client.$executeRawUnsafe('DROP FUNCTION reject_test_publication()');
 }
 expect(await publicContent.readPublished(f.target)).toBeNull();
 expect(await client.contentRoute.count({ where: f.target })).toBe(0);
 expect(await client.contentVersion.findUniqueOrThrow({ where: { id: ref.draftId } })).toMatchObject({ state: 'draft', publishedAt: null });
 await publish(ref, f.actor);
});
it('denies missing capability, cross-editor preview, disabled editor and archived entity', async () => {
 const f = await fixture(); const ref = await draft(f); const other = await fixture();
 await expect(service.previewDraft(ref, other.actor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
 await expect(service.proposeDraft({ ...f.target, expectedRevision: 0, replacement: f.replacement, rationale: 'Denied', operationKey: randomUUID() }, { ...f.actor, capabilities: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
 const preview = await service.previewDraft(ref, f.actor);
 await expect(service.publishVersion({ draftId: ref.draftId, expectedRevision: 0, previewDigest: preview.digest }, { ...f.actor, capabilities: ['content:read'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
 await client.editorUser.update({ where: { id: f.actor.editorId }, data: { enabled: false } });
 await expect(service.previewDraft(ref, f.actor)).rejects.toMatchObject({ code: 'FORBIDDEN' });
 await client.editorUser.update({ where: { id: f.actor.editorId }, data: { enabled: true } });
 await client.contentEntity.update({ where: { id: f.target.entityId }, data: { archivedAt: new Date() } });
 await expect(publish(ref, f.actor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
 await expect(draft(f)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
it('publication retries return original receipt without second revision or audit', async () => {
 const f = await fixture(); const ref = await draft(f); const preview = await service.previewDraft(ref, f.actor);
 const input = { draftId: ref.draftId, expectedRevision: 0, previewDigest: preview.digest };
 const result = await service.publishVersion(input, f.actor);
 expect(await service.publishVersion(input, f.actor)).toEqual(result);
 await publish(await draft(f, 1, 'Next'), f.actor);
 expect(await service.publishVersion(input, f.actor)).toEqual(result);
 await expect(service.publishVersion({ ...input, previewDigest: 'changed' }, f.actor)).rejects.toMatchObject({ code: 'CONFLICT' });
 expect(await client.adminAuditLog.count({ where: { versionId: ref.draftId, action: 'publish' } })).toBe(1);
});
it('slug changes require reviewed redirect coverage before publication', async () => {
 const f = await fixture(); await publish(await draft(f), f.actor);
 const replacement = { ...f.replacement, slug: randomUUID() };
 const ref = await service.proposeDraft({ ...f.target, expectedRevision: 1, replacement, rationale: 'Move', operationKey: randomUUID() }, f.actor);
 await expect(publish(ref, f.actor)).rejects.toMatchObject({ code: 'INVALID' });
 await client.redirect.create({ data: { sourcePath: `/en/${f.replacement.slug}`, targetPath: `/en/${replacement.slug}`, status: 301, reason: 'Reviewed move', sourceInventoryRef: 'reviewed-fixture' } });
 await publish(ref, f.actor);
 expect(await client.contentRoute.count({ where: { locale: 'en', path: `/${f.replacement.slug}` } })).toBe(0);
 expect(await publicContent.readPublished(f.target)).toMatchObject({ revision: 2, slug: replacement.slug });
});
it('rejects unsafe slugs and empty operation metadata without saving draft', async () => {
 const f = await fixture();
 for (const slug of ['../escape', '/absolute', 'a//b', 'a?b', 'a#b', '%2f', 'admin', 'api/x']) {
  await expect(service.proposeDraft({ ...f.target, expectedRevision: 0, replacement: { ...f.replacement, slug }, rationale: 'Invalid', operationKey: randomUUID() }, f.actor)).rejects.toMatchObject({ code: 'INVALID' });
 }
 await expect(service.proposeDraft({ ...f.target, expectedRevision: 0, replacement: f.replacement, rationale: '', operationKey: '' }, f.actor)).rejects.toMatchObject({ code: 'INVALID' });
 expect(await client.contentVersion.count({ where: f.target })).toBe(0);
});
it('preserves supersession lineage and forbids reversing lifecycle or publication time', async () => {
 const f = await fixture(); const first = await draft(f); await publish(first, f.actor);
 const second = await draft(f, 1, 'Second'); await publish(second, f.actor);
 const old = await client.contentVersion.findUniqueOrThrow({ where: { id: first.draftId } });
 expect(await client.contentVersion.findUniqueOrThrow({ where: { id: second.draftId } })).toMatchObject({ supersedesVersionId: first.draftId });
 await expect(client.contentVersion.update({ where: { id: first.draftId }, data: { state: 'published' } })).rejects.toThrow();
 await expect(client.contentVersion.update({ where: { id: second.draftId }, data: { publishedAt: new Date(0) } })).rejects.toThrow();
 expect((await client.contentVersion.findUniqueOrThrow({ where: { id: first.draftId } })).publishedAt).toEqual(old.publishedAt);
});
it('canonical preview digest ignores object insertion order while including SEO, media and route fields', async () => {
 const f = await fixture(); const replacement = { ...f.replacement, seo: { title: 'SEO', description: 'Description', image: { mediaId: randomUUID(), alt: 'Alt' } }, blocks: [{ type: 'paragraph' as const, text: 'Text' }] };
 const input = { ...f.target, expectedRevision: 0, replacement, rationale: 'Canonical', operationKey: randomUUID() };
 const ref = await service.proposeDraft(input, f.actor);
 expect(await service.proposeDraft({ ...input, replacement: { blocks: replacement.blocks, seo: replacement.seo, visibility: replacement.visibility, slug: replacement.slug, title: replacement.title, kind: replacement.kind } }, f.actor)).toEqual(ref);
 const preview = await service.previewDraft(ref, f.actor);
 expect((await service.previewDraft(ref, f.actor)).digest).toBe(preview.digest);
 expect(preview.changes.map(x => x.path)).toEqual(expect.arrayContaining(['/seo/title', '/seo/image/alt', '/blocks', '/slug']));
});
