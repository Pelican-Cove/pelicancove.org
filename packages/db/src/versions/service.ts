import { createHash } from 'node:crypto';
import type { ContentPayload } from '../content/types.js';
import type { PreviewData, PublishInput, PublishResult } from './types.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { appendAudit } from '../audit/repository.js';
import type { DraftInput, DraftRef, EditorActor } from './types.js';
import { VersionError } from './types.js';
function canonical(value: unknown): string {
 if (value === null || typeof value !== 'object') return JSON.stringify(value);
 if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
 return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}
function validate(input: Pick<DraftInput, 'replacement' | 'rationale' | 'operationKey'>) {
 const slug = input.replacement.slug;
 if (!input.operationKey?.trim() || input.operationKey.length > 200 || !input.rationale?.trim() || input.rationale.length > 2000 || typeof slug !== 'string' || slug.length > 200 || (slug !== '' && !/^[a-z0-9]+(?:[/-][a-z0-9]+)*$/.test(slug)) || /^(admin|api)(\/|$)/.test(slug)) throw new VersionError('INVALID');
}
function route(slug: string): string { return slug ? `/${slug}` : '/'; }
function diff(before: unknown, after: unknown, path: string, changes: PreviewData['changes']) {
 if (canonical(before) === canonical(after)) return;
 if (after && typeof after === 'object' && !Array.isArray(after) && (before === null || (typeof before === 'object' && !Array.isArray(before)))) {
  const a = (before ?? {}) as Record<string, unknown>; const b = after as Record<string, unknown>;
  for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) diff(a[key] ?? null, b[key] ?? null, `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`, changes);
 } else changes.push({ path, before, after });
}
export class VersionService {
 constructor(private readonly client: PrismaClient) {}
 private async authorize(tx: Prisma.TransactionClient, actor: EditorActor, capability: string) {
  const editor = await tx.editorUser.findUnique({ where: { id: actor.editorId } });
  if (!editor?.enabled || editor.status !== 'active' || !editor.authSubject || !actor.capabilities.includes(capability)) throw new VersionError('FORBIDDEN');
 }
 private async preview(tx: Prisma.TransactionClient, draftId: string, actor: EditorActor): Promise<PreviewData> {
  await this.authorize(tx, actor, 'content:read');
  const version = await tx.contentVersion.findUnique({ where: { id: draftId } });
  if (!version || version.proposedByEditorId !== actor.editorId) throw new VersionError('NOT_FOUND');
  const row = await tx.contentLocale.findUniqueOrThrow({ where: { entityId_locale: { entityId: version.entityId, locale: version.locale } }, include: { publishedVersion: true, entity: true } });
  if (row.entity.archivedAt) throw new VersionError('NOT_FOUND');
  if (version.state !== 'draft' || row.revision !== version.baseRevision) throw new VersionError('CONFLICT');
  const before = row.publishedVersion?.payloadJson as ContentPayload | undefined;
  const after = version.payloadJson as ContentPayload;
  const changes: PreviewData['changes'] = [];
  diff(before ?? null, after, '', changes);
  const canonicalPath = `/${version.locale}${route(after.slug)}`;
  const digest = createHash('sha256').update(canonical({ draftId, entityId: version.entityId, locale: version.locale, baseRevision: version.baseRevision, before: before ?? null, after, canonicalPath })).digest('hex');
  return { draftId, baseRevision: version.baseRevision, digest, before: before ?? null, after, changes, canonicalPath };
 }
 previewDraft({ draftId }: { draftId: string }, actor: EditorActor): Promise<PreviewData> {
  return this.client.$transaction(tx => this.preview(tx, draftId, actor));
 }
 /** Internal server transaction only. Human session/CSRF/confirmation verification belongs to caller. Never expose as model tool. */
 async publishVersion(input: PublishInput, actor: EditorActor): Promise<PublishResult> {
  try {
   return await this.client.$transaction(async tx => {
    await this.authorize(tx, actor, 'content:publish');
    const version = await tx.contentVersion.findUnique({ where: { id: input.draftId } });
    if (!version || version.proposedByEditorId !== actor.editorId) throw new VersionError('NOT_FOUND');
    await tx.$queryRaw`SELECT entity_id FROM content_locales WHERE entity_id = ${version.entityId}::uuid AND locale = ${version.locale}::"Locale" FOR UPDATE`;
    const receipt = await tx.adminAuditLog.findFirst({ where: { versionId: version.id, action: 'publish', actorId: actor.editorId } });
    if (receipt) {
     if (receipt.redactedReason !== input.previewDigest || input.expectedRevision !== version.baseRevision) throw new VersionError('CONFLICT');
     return { entityId: version.entityId, locale: version.locale, versionId: version.id, revision: version.baseRevision + 1, canonicalPath: `/${version.locale}${route((version.payloadJson as ContentPayload).slug)}` };
    }
    const preview = await this.preview(tx, input.draftId, actor);
    if (input.expectedRevision !== version.baseRevision || preview.digest !== input.previewDigest) throw new VersionError('CONFLICT');
    const key = { entityId: version.entityId, locale: version.locale };
    const row = await tx.contentLocale.findUniqueOrThrow({ where: { entityId_locale: key } });
    if (row.publishedVersionId && row.slug !== preview.after.slug) {
     const redirect = await tx.redirect.findUnique({ where: { sourcePath: `/${version.locale}${route(row.slug ?? '')}` } });
     if (!redirect || redirect.status !== 301 || redirect.targetPath !== preview.canonicalPath) throw new VersionError('INVALID', 'Reviewed redirect required');
    }
    if (row.publishedVersionId) await tx.contentVersion.update({ where: { id: row.publishedVersionId }, data: { state: 'superseded' } });
    await tx.contentVersion.update({ where: { id: version.id }, data: { state: 'published', publishedAt: new Date() } });
    await tx.contentLocale.update({ where: { entityId_locale: key }, data: { revision: { increment: 1 }, publishedVersionId: version.id, slug: preview.after.slug } });
    await tx.contentRoute.deleteMany({ where: key });
    await tx.contentRoute.create({ data: { ...key, path: route(preview.after.slug) } });
    await appendAudit(tx, actor, 'publish', version.entityId, version.id, preview.digest);
    return { ...key, versionId: version.id, revision: row.revision + 1, canonicalPath: preview.canonicalPath };
   });
  } catch (error) {
   if ((error as { code?: string }).code === 'P2002') throw new VersionError('CONFLICT');
   throw error;
  }
 }
 async proposeRevert(input: import('./types.js').RevertInput, actor: EditorActor): Promise<DraftRef> {
  const source = await this.client.contentVersion.findUnique({ where: { id: input.sourceVersionId } });
  if (!source || source.entityId !== input.entityId || source.locale !== input.locale || source.state === 'draft') throw new VersionError('NOT_FOUND');
  return this.proposeDraft({ ...input, replacement: source.payloadJson as ContentPayload }, actor);
 }
 async proposeCreate(input: import('./types.js').CreateInput, actor: EditorActor): Promise<DraftRef> {
  return this.client.$transaction(async tx => {
   await this.authorize(tx, actor, 'content:propose');
   validate(input);
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.operationKey}, 0))::text`;
   const prior = await tx.contentVersion.findUnique({ where: { operationKey: input.operationKey } });
   if (prior) return this.draft(tx, { ...input, entityId: prior.entityId, expectedRevision: 0 }, actor);
   if (input.kind !== input.replacement.kind) throw new VersionError('INVALID');
   const entity = await tx.contentEntity.create({ data: { kind: input.kind, locales: { create: { locale: input.locale } } } });
   switch (input.kind) {
    case 'page': await tx.page.create({ data: { entityId: entity.id, pageKey: entity.id } }); break;
    case 'post': await tx.post.create({ data: { entityId: entity.id, subtype: 'article' } }); break;
    case 'event': await tx.event.create({ data: { entityId: entity.id } }); break;
    case 'team': await tx.team.create({ data: { entityId: entity.id } }); break;
    case 'board': await tx.board.create({ data: { entityId: entity.id } }); break;
    case 'workshop': await tx.workshop.create({ data: { entityId: entity.id } }); break;
    case 'partner': await tx.partner.create({ data: { entityId: entity.id } }); break;
    case 'site_settings': await tx.siteSettings.create({ data: { entityId: entity.id } }); break;
   }
   return this.draft(tx, { ...input, entityId: entity.id, expectedRevision: 0 }, actor);
  });
 }
 proposeDraft(input: DraftInput, actor: EditorActor): Promise<DraftRef> {
  return this.client.$transaction(tx => this.draft(tx, input, actor));
 }
 private async draft(tx: Prisma.TransactionClient, input: DraftInput, actor: EditorActor): Promise<DraftRef> {
   await this.authorize(tx, actor, 'content:propose');
   validate(input);
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.operationKey}, 0))::text`;
   const prior = await tx.contentVersion.findUnique({ where: { operationKey: input.operationKey } });
   if (prior) {
    if (prior.entityId !== input.entityId || prior.locale !== input.locale || prior.baseRevision !== input.expectedRevision || prior.proposedByEditorId !== actor.editorId || prior.rationale !== input.rationale || canonical(prior.payloadJson) !== canonical(input.replacement)) throw new VersionError('CONFLICT');
    return { draftId: prior.id, baseRevision: prior.baseRevision };
   }
   const row = await tx.contentLocale.findUnique({ where: { entityId_locale: { entityId: input.entityId, locale: input.locale } }, include: { entity: true } });
   if (!row || row.entity.archivedAt) throw new VersionError('NOT_FOUND');
   if (row.revision !== input.expectedRevision) throw new VersionError('CONFLICT');
   if (row.entity.kind !== input.replacement.kind) throw new VersionError('INVALID');
   const version = await tx.contentVersion.create({ data: { entityId: input.entityId, locale: input.locale, baseRevision: row.revision, supersedesVersionId: row.publishedVersionId, payloadJson: input.replacement as unknown as Prisma.InputJsonValue, proposedByEditorId: actor.editorId, rationale: input.rationale, operationKey: input.operationKey } });
   await appendAudit(tx, actor, 'draft', input.entityId, version.id);
   return { draftId: version.id, baseRevision: version.baseRevision };
 }
}