import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { contentSchema } from '../packages/admin-agent/dist/contracts/content.js';
export const root = fileURLToPath(new URL('../', import.meta.url));
export function loadMigration() {
 const read = name => JSON.parse(readFileSync(path.join(root, 'migration', name), 'utf8'));
 return { manifest: read('source-manifest.json'), assets: read('assets.json'), redirects: read('redirects.json'), records: readdirSync(path.join(root, 'migration/content')).filter(f => f.endsWith('.json')).sort().map(f => read('content/' + f)) };
}
export function verifyMigration(data = loadMigration()) {
 const { manifest, assets, redirects, records } = data;
 assert.equal(manifest.length, 59); assert.equal(new Set(manifest.map(r => r.sourceUrl)).size, 59);
 assert.equal(assets.length, 156); assert.equal(new Set(assets.map(r => r.sourceUrl)).size, assets.length);
 assert.equal(redirects.length, 61); assert.equal(new Set(redirects.map(r => r.sourcePath)).size, 61);
 const paths = new Set(records.map(r => '/en' + (r.payload.slug ? '/' + r.payload.slug : '')));
 assert.equal(paths.size, records.length);
 const media = new Map();
 for (const row of assets) {
  assert.ok(['downloaded', 'deduped', 'excluded'].includes(row.status)); assert.ok(row.reason && row.rightsNote);
  if (row.status === 'excluded') { assert.equal(row.localPath, null); continue; }
  assert.match(row.localPath, /^\/media\/[a-f0-9]{64}\.(jpg|png|gif|webp)$/);
  const bytes = readFileSync(path.join(root, 'apps/web/public', row.localPath));
  assert.equal(bytes.length, row.bytes); assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256);
  media.set(mediaId(row.sha256), row);
 }
 for (const row of manifest) {
  assert.ok(['migrate', 'merge', 'retire'].includes(row.disposition)); assert.match(row.sourceHash, /^[a-f0-9]{64}$/);
  if (row.disposition !== 'retire') assert.ok(paths.has(row.targetPath), row.targetPath);
  const redirect = redirects.find(r => r.sourcePath === new URL(row.sourceUrl).pathname);
  assert.equal(redirect.targetPath, row.targetPath); assert.equal(redirect.status, row.disposition === 'retire' ? 410 : 301);
 }
 for (const row of redirects) { if (row.status === 301) assert.ok(paths.has(row.targetPath)); else assert.equal(row.status, 410); }
 for (const record of records) {
  assert.ok(!/recipient_id/i.test(JSON.stringify(record)), 'Personalised newsletter link must be cleaned before import');
  contentSchema.parse(record.payload);
  assert.ok(manifest.some(r => r.sourceUrl === record.sourceUrl && r.sourceHash === record.sourceHash));
  const visit = value => {
   if (!value || typeof value !== 'object') return;
   if (value.mediaId) { assert.ok(media.has(value.mediaId), value.mediaId); assert.ok(typeof value.alt === 'string'); }
   if (value.href?.startsWith('/')) assert.ok(paths.has(value.href), value.href);
   for (const child of Object.values(value)) if (typeof child === 'object') visit(child);
  }; visit(record.payload);
 }
 const editorial = records.filter(r => r.payload.kind === 'post'); assert.equal(editorial.length, 19);
 for (const row of editorial) { assert.ok(['article', 'news', 'newsletter'].includes(row.subtype)); assert.ok(Number.isFinite(Date.parse(row.originalPublishedAt))); }
 return { sourceUrls: manifest.length, dispositions: Object.fromEntries(['migrate', 'merge', 'retire'].map(d => [d, manifest.filter(r => r.disposition === d).length])), records: records.length, editorialRecords: editorial.length, redirects: redirects.length, assets: assets.length, assetDispositions: Object.fromEntries(['downloaded', 'deduped', 'excluded'].map(d => [d, assets.filter(r => r.status === d).length])), totalMediaBytes: assets.filter(r => r.status === 'downloaded').reduce((n, r) => n + r.bytes, 0), brokenLocalMediaReferences: 0 };
}
export function mediaId(hash) { return `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`; }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
 try { const report = verifyMigration(); console.log(JSON.stringify({ ...report, urls: loadMigration().manifest, assetRows: loadMigration().assets }, null, 2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
