import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Committed WebP containers allow only minimal rights-bearing XMP; ICC is color data.
test('committed media has no private metadata; attribution remains allowed', () => {
 for (const file of readdirSync('apps/web/public/media').filter(file => !file.endsWith('.svg'))) {
  const bytes = readFileSync('apps/web/public/media/' + file);
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file);
  for (let offset = 12; offset < bytes.length;) {
   const kind = bytes.toString('ascii', offset, offset + 4);
   const size = bytes.readUInt32LE(offset + 4);
   const data = bytes.subarray(offset + 8, offset + 8 + size);
   assert.notEqual(kind, 'EXIF', file + ': EXIF must be absent (all source orientations normal)');
   if (kind === 'XMP ') {
    const xml = data.toString();
    const tags = [...xml.matchAll(/<\/?([\w-]+:[\w-]+)/g)].map(match => match[1]);
    const allowed = new Set(['x:xmpmeta', 'rdf:RDF', 'rdf:Description', 'rdf:Seq', 'rdf:Bag', 'rdf:Alt', 'rdf:li', 'dc:creator', 'dc:rights', 'photoshop:Credit', 'photoshop:Copyright', 'xmpRights:UsageTerms', 'crs:LookCopyright', 'pdf:Author']);
    assert.ok(tags.every(tag => allowed.has(tag)), file + ': non-attribution XMP');
    assert.ok(!/serial|date|region|history|documentid|instanceid|software|creatortool|gps|rawfilename|toolkit/i.test(xml), file + ': private XMP');
   }
   offset += 8 + size + (size % 2);
  }
 }
});
