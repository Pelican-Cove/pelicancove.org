// One-off lossless WebP container rewrite. No encoder or new dependency.
import { readFileSync, writeFileSync, readdirSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const sharp = createRequire(require.resolve('next/package.json'))('sharp');
const dir = 'apps/web/public/media/';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const id = h => `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const tags = ['XMP-dc:Creator', 'XMP-dc:Rights', 'XMP-photoshop:Credit', 'XMP-photoshop:Copyright', 'XMP-xmpRights:UsageTerms', 'XMP-crs:LookCopyright', 'XMP-pdf:Author'];
const inventory = JSON.parse(execFileSync('exiftool', ['-json', '-G1', '-s', dir], { encoding: 'utf8' }));
const replacements = []; const report = [];
for (const row of inventory.filter(row => row.SourceFile.endsWith('.webp'))) {
 const file = row.SourceFile; const before = readFileSync(file);
 assert.equal(before.toString('ascii', 0, 4), 'RIFF');
 assert.ok(!row['IFD0:Orientation'] || row['IFD0:Orientation'] === 'Horizontal (normal)', 'Non-normal orientation requires separate handling');
 const chunks = []; let hadMetadata = false;
 for (let offset = 12; offset < before.length;) {
  const size = before.readUInt32LE(offset + 4); const kind = before.toString('ascii', offset, offset + 4);
  const chunk = Buffer.from(before.subarray(offset, offset + 8 + size + size % 2));
  if (['EXIF', 'XMP '].includes(kind)) hadMetadata = true;
  else { if (kind === 'VP8X') chunk[8] &= ~0x0c; chunks.push(chunk); }
  offset += 8 + size + size % 2;
 }
 if (!hadMetadata) continue;
 const attribution = tags.filter(tag => row[tag] !== undefined);
 if (attribution.length) {
  const xml = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">${attribution.map(tag => { const name = tag.slice(4).replace('dc:Creator', 'dc:creator').replace('dc:Rights', 'dc:rights'); const values = [].concat(row[tag]); return `<${name}>` + (name === 'dc:creator' ? `<rdf:Seq>${values.map(v => `<rdf:li>${escape(v)}</rdf:li>`).join('')}</rdf:Seq>` : escape(values.join('; '))) + `</${name}>`; }).join('')}</rdf:Description></rdf:RDF></x:xmpmeta>`;
  const data = Buffer.from(xml); const header = Buffer.alloc(8); header.write('XMP '); header.writeUInt32LE(data.length, 4);
  chunks.push(Buffer.concat([header, data, Buffer.alloc(data.length % 2)]));
  const extended = chunks.find(chunk => chunk.toString('ascii', 0, 4) === 'VP8X'); assert.ok(extended); extended[8] |= 4;
 }
 const body = Buffer.concat(chunks); const header = Buffer.from(before.subarray(0, 12)); header.writeUInt32LE(body.length + 4, 4);
 const after = Buffer.concat([header, body]);
 const decode = async bytes => sharp(bytes).rotate().raw().toBuffer({ resolveWithObject: true });
 const a = await decode(before); const b = await decode(after); assert.deepEqual(b, a, 'Decoded pixels differ');
 const am = await sharp(before).metadata(); const bm = await sharp(after).metadata(); assert.deepEqual(bm.icc, am.icc, 'ICC differs');
 const oldHash = hash(before), newHash = hash(after); const newFile = dir + newHash + '.webp';
 writeFileSync(file, after); renameSync(file, newFile);
 const preserved = JSON.parse(execFileSync('exiftool', ['-json', '-G1', '-s', newFile], { encoding: 'utf8' }))[0];
 for (const tag of attribution) assert.deepEqual(preserved[tag], row[tag], 'Attribution differs: ' + tag);
 replacements.push([oldHash, newHash], [id(oldHash), id(newHash)]);
 report.push({ oldHash, newHash, beforeBytes: before.length, afterBytes: after.length, pixelIdentity: true, iccIdentity: true, attributionTags: attribution });
}
for (const folder of ['migration', 'migration/content']) for (const name of readdirSync(folder).filter(name => name.endsWith('.json'))) {
 const file = folder + '/' + name; let text = readFileSync(file, 'utf8');
 for (const [from, to] of replacements) text = text.replaceAll(from, to);
 if (file === 'migration/assets.json') { const rows = JSON.parse(text); for (const row of rows) if (row.localPath) row.bytes = readFileSync('apps/web/public' + row.localPath).length; text = JSON.stringify(rows, null, 2) + '\n'; }
 if (text !== readFileSync(file, 'utf8')) writeFileSync(file, text);
}
console.log(JSON.stringify({ rewritten: report.length, files: report }, null, 2));
