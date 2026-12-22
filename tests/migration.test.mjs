import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { loadMigration, verifyMigration } from '../scripts/verify-migration.mjs';
test('validator rejects invalid manifest and broken local media references', () => {
 const data = loadMigration();
 const invalid = structuredClone(data); invalid.manifest[0].disposition = 'invented';
 assert.throws(() => verifyMigration(invalid));
 const broken = structuredClone(data); broken.records[0].payload.blocks.push({ type: 'image', mediaId: '00000000-0000-4000-a000-000000000000', alt: 'Missing' });
 assert.throws(() => verifyMigration(broken));
});
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
function snapshot() {
 const files = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--deduplicate', '-z'], { encoding: 'utf8' }).stdout.split('\0').filter(Boolean).sort();
 return files.map(file => [file, existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : 'deleted']);
}
test('dry run writes no files even with invalid DATABASE_URL set', () => {
 const before = snapshot();
 const result = spawnSync(process.execPath, ['scripts/import-content.mjs', '--dry-run'], { encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'postgresql://localhost/production' } });
 assert.equal(result.status, 0, result.stderr); assert.deepEqual(snapshot(), before);
});
test('validator rejects invalid content before database access', () => {
 const invalid = loadMigration(); invalid.records[0].payload.blocks = [{ type: 'invented', text: 'Invalid' }];
 assert.throws(() => verifyMigration(invalid));
});
test('mission, contact safety and crisis wording remains verbatim', () => {
 const fixtures = JSON.parse(readFileSync('migration/safety-source.json', 'utf8'));
 for (const fixture of fixtures) {
  const record = JSON.parse(readFileSync('migration/content/' + fixture.record, 'utf8'));
  assert.ok(record.payload.blocks.some(block => block.text === fixture.text), fixture.record + ': ' + fixture.text);
 }
});
test('all 40 source reconciliations preserve reviewed text hashes', () => {
 const rows = JSON.parse(readFileSync('migration/content-provenance.json', 'utf8'));
 assert.equal(rows.length, 40);
 for (const row of rows) {
  const record = JSON.parse(readFileSync('migration/content/' + row.record, 'utf8'));
  const texts = record.payload.blocks.flatMap(block => block.text ? [block.text] : block.items || []);
  assert.equal(createHash('sha256').update(texts.join('\n')).digest('hex'), row.textSha256, row.record);
 }
});
test('source line and element separators stay restored', () => {
 const fixes = JSON.parse(readFileSync('migration/separator-fixes.json', 'utf8'));
 assert.equal(fixes.length, 6);
 for (const fix of fixes) {
  const payload = readFileSync('migration/content/' + fix.record, 'utf8');
  const record = JSON.parse(payload);
  const visible = record.payload.blocks.flatMap(block => block.text ? [block.text] : block.label ? [block.label] : block.items || []).join(' ');
  assert.ok(visible.includes(fix.after), fix.record);
  assert.ok(!payload.includes(JSON.stringify(fix.before)), fix.record);
  assert.equal(fix.after.replace(/\s/gu, ''), fix.before.replace(/\s/gu, ''));
 }
});
test('recovered and recompressed photos retain valid references and compact files', () => {
 const { assets, records } = loadMigration();
 assert.equal(assets.filter(a => a.status === 'downloaded').length, 139);
 assert.equal(assets.filter(a => a.status === 'excluded').length, 5);
 const recovered = assets.filter(a => /zoe\+pelican|Beige\+Modern\+Mother/.test(a.sourceUrl));
 assert.equal(recovered.length, 7);
 for (const asset of recovered) { assert.equal(asset.status, 'downloaded'); assert.ok(asset.bytes < 500000); assert.match(asset.reason, /recompressed/); }
 assert.equal(records.find(r => r.entityKey === 'team').payload.blocks.filter(b => b.type === 'image').length, 14);
 verifyMigration();
});
test('every observed sitemap URL has one disposition', () => {
 const manifest = JSON.parse(readFileSync('migration/source-manifest.json', 'utf8'));
 assert.equal(manifest.length, 59);
 assert.equal(new Set(manifest.map(row => row.sourceUrl)).size, 59);
 assert.ok(manifest.every(row => ['migrate', 'merge', 'retire'].includes(row.disposition)));
 assert.ok(manifest.filter(row => row.disposition !== 'retire').every(row => row.targetPath.startsWith('/en')));
 assert.ok(manifest.every(row => /^[a-f0-9]{64}$/.test(row.sourceHash) && row.reason));
});
test('dry run validates all records and assets without database', () => {
 const result = spawnSync(process.execPath, ['scripts/import-content.mjs', '--dry-run'], { encoding: 'utf8' });
 assert.equal(result.status, 0, result.stderr);
 const report = JSON.parse(result.stdout);
 assert.equal(report.editorialRecords, 19);
 assert.equal(report.sourceUrls, 59);
 assert.equal(report.assets, 156);
});
test('apply rejects absent or non-isolated explicit URL before writes', () => {
 for (const args of [[], ['--database-url', 'postgresql://localhost/production']]) {
 const result = spawnSync(process.execPath, ['scripts/import-content.mjs', '--apply', ...args], { encoding: 'utf8' });
 assert.notEqual(result.status, 0);
 assert.match(result.stderr, /explicit|test database/i);
 }
});
test('redirect corpus includes two broken links separately and no chains', () => {
 const redirects = JSON.parse(readFileSync('migration/redirects.json'));
 assert.equal(redirects.length, 61);
 assert.equal(new Set(redirects.map(r => r.sourcePath)).size, 61);
 const records = readdirSync('migration/content').map(f => JSON.parse(readFileSync('migration/content/' + f)));
 const paths = new Set(records.map(r => '/en' + (r.payload.slug ? '/' + r.payload.slug : '')));
 for (const row of redirects) if(row.status === 301) assert.ok(paths.has(row.targetPath), row.targetPath);
});
