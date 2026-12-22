import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Run after any fresh extraction, before importing. Never fetch personalised links.
const records = ['news.json', 'news--local-low-cost-resources-mental-health-services-and-free-virtual-employment-rights-clinic.json'];
const provenancePath = new URL('../migration/content-provenance.json', import.meta.url);
const provenance = JSON.parse(readFileSync(provenancePath, 'utf8'));
for (const name of records) {
 const file = new URL('../migration/content/' + name, import.meta.url);
 const record = JSON.parse(readFileSync(file, 'utf8'));
 record.payload.blocks = record.payload.blocks.filter(block => !isDeadNewsletterLink(block.href)).map(block => {
  if (block.text) block.text = block.text.replace(/Source:\s*https:\/\/alhambrasource\.dm\.networkforgood\.com\/[^\s]+/g, 'Source: Alhambra Source');
  return block;
 });
 const row = provenance.find(row => row.record === name);
 const texts = record.payload.blocks.flatMap(block => block.text ? [block.text] : block.items || []);
 row.textBlockCount = texts.length;
 row.textSha256 = createHash('sha256').update(texts.join('\n')).digest('hex');
 const note = ' Dead personalised newsletter actions removed; source attribution retained as Alhambra Source.';
 if (!row.review.includes(note.trim())) row.review += note;
 writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
}
writeFileSync(provenancePath, JSON.stringify(provenance, null, 2) + '\n');
function isDeadNewsletterLink(href) {
 if (!href) return false;
 try { return new URL(href).hostname === 'alhambrasource.dm.networkforgood.com'; }
 catch { return false; }
}
