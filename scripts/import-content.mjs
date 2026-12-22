import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { verifyMigration, loadMigration, mediaId } from './verify-migration.mjs';
import { assertTestDatabase } from './test-database.mjs';
export async function importContent(databaseUrl) {
 if (!databaseUrl) throw new Error('Apply requires explicit --database-url for isolated test database');
 assertTestDatabase(databaseUrl);
 const report = verifyMigration();
 const { contentSchema } = await import('../packages/admin-agent/dist/contracts/content.js');
 const { records, assets } = loadMigration();
 for (const record of records) contentSchema.parse(record.payload);
 const { createClient, VersionService } = await import('../packages/db/dist/src/index.js');
 const client = createClient(databaseUrl); const service = new VersionService(client);
 try {
 const editor = await client.editorUser.upsert({ where: { email: 'migration@pelicancove.org' }, update: {}, create: { email: 'migration@pelicancove.org', displayName: 'Trusted public content migration', authSubject: 'system:public-content-migration', status: 'active', enabled: true, role: 'administrator' } });
 const actor = { editorId: editor.id, capabilities: ['content:read', 'content:propose', 'content:publish'], requestId: randomUUID() };
 for (const asset of assets.filter(r => r.status === 'downloaded')) {
  await client.mediaAsset.upsert({ where: { localPath: asset.localPath }, update: {}, create: { id: mediaId(asset.sha256), localPath: asset.localPath, mime: asset.mime, bytes: BigInt(asset.bytes), sha256: asset.sha256, sourceUrl: asset.sourceUrl, rightsNote: asset.rightsNote } });
 }
 let imported = 0; let unchanged = 0; const reviewRequired = [];
 for (const record of records) {
  const operationKey = 'squarespace:' + createHash('sha256').update(record.sourceUrl).digest('hex');
  const rationale = `Public source import SHA-256 ${record.sourceHash}`;
  const prior = await client.contentVersion.findUnique({ where: { operationKey } });
  if (prior && (prior.rationale !== rationale || JSON.stringify(prior.payloadJson) !== JSON.stringify(record.payload))) {
   // PostgreSQL JSONB reorders keys; compare normalized structures, not JSON key order.
   const stable = v => v && typeof v === 'object' ? Array.isArray(v) ? v.map(stable) : Object.fromEntries(Object.entries(v).sort(([a],[b]) => a.localeCompare(b)).map(([k,x]) => [k,stable(x)])) : v;
   if (prior.rationale !== rationale || JSON.stringify(stable(prior.payloadJson)) !== JSON.stringify(stable(record.payload))) { reviewRequired.push(record.sourceUrl); continue; }
  }
  if (prior?.state !== 'draft' && prior) { unchanged++; continue; }
  const draft = await service.proposeCreate({ kind: record.payload.kind, locale: 'en', replacement: record.payload, rationale, operationKey }, actor);
  const preview = await service.previewDraft({ draftId: draft.draftId }, actor);
  await service.publishVersion({ draftId: draft.draftId, expectedRevision: draft.baseRevision, previewDigest: preview.digest }, actor);
  const version = await client.contentVersion.findUniqueOrThrow({ where: { id: draft.draftId } });
  if (record.payload.kind === 'post') await client.post.update({ where: { entityId: version.entityId }, data: { subtype: record.subtype, originalPublishedAt: new Date(record.originalPublishedAt) } });
  imported++;
 }
 return { ...report, imported, unchanged, reviewRequired, entityCount: await client.contentEntity.count(), versionCount: await client.contentVersion.count() };
 } finally { await client.$disconnect(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
 try {
 const args = process.argv.slice(2);
 if (args[0] === '--dry-run' && args.length === 1) {
  const report = verifyMigration();
  const { contentSchema } = await import('../packages/admin-agent/dist/contracts/content.js');
  for (const record of loadMigration().records) contentSchema.parse(record.payload);
  console.log(JSON.stringify(report, null, 2));
 } else if (args[0] === '--apply') {
  const index = args.indexOf('--database-url');
  if (index < 0 || !args[index + 1]) throw new Error('Apply requires explicit --database-url for isolated test database');
  const report = await importContent(args[index + 1]); console.log(JSON.stringify(report, null, 2)); if (report.reviewRequired.length) process.exitCode = 2;
 } else throw new Error('Use --dry-run or --apply --database-url <isolated URL>');
 } catch (error) { console.error(error.message); process.exitCode = 1; }
}
