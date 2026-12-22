import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

test('tracked migration content contains no personalised recipient links', () => {
 const files = execFileSync('git', ['ls-files', '-z', 'migration'], { encoding: 'utf8' }).split('\0').filter(Boolean);
 const affected = files.filter(file => /recipient_id/i.test(readFileSync(file, 'utf8')));
 // Report paths only: never expose personal values in assertion output.
 assert.equal(affected.length, 0, 'Personalised link remains in: ' + affected.join(', '));
});
test('dead newsletter actions are removed while source attribution remains', () => {
 for (const name of ['news', 'news--local-low-cost-resources-mental-health-services-and-free-virtual-employment-rights-clinic']) {
  const blocks = read(name);
  assert.ok(blocks.some(block => block.text === 'Source: Alhambra Source'));
  assert.ok(blocks.every(block => !block.href?.includes('alhambrasource.dm.networkforgood.com')));
 }
});
test('newsletter cleanup is repeatable without changing reviewed content', () => {
 const files = ['migration/content/news.json', 'migration/content/news--local-low-cost-resources-mental-health-services-and-free-virtual-employment-rights-clinic.json', 'migration/content-provenance.json'];
 const before = files.map(file => readFileSync(file, 'utf8'));
 execFileSync(process.execPath, ['scripts/clean-newsletter-links.mjs']);
 assert.deepEqual(files.map(file => readFileSync(file, 'utf8')), before);
});
const read = name => JSON.parse(readFileSync('migration/content/' + name + '.json')).payload.blocks;
test('home links sit beside matching source sections with unchanged destinations', () => {
 const blocks = read('home');
 for (const [label, preceding, href] of [
  ['Book a therapy session', 'Therapy is available', '/en/contact'],
  ['Learn more', 'Learn more about Pelican Cove', '/en/about'],
  ['Resources', 'If you or someone you know', '/en/crisis-resources'],
  ['Find out How', 'Because we aim', '/en/get-involved']
 ]) {
  const index = blocks.findIndex(block => block.label === label);
  assert.ok(blocks[index - 1]?.text?.startsWith(preceding), label);
  assert.equal(blocks[index].href, href);
 }
});
test('contact body has separate address and single actionable phone/email; no appended duplicate', () => {
 const blocks = read('contact');
 const phone = blocks.filter(block => block.href?.startsWith('tel:'));
 const email = blocks.filter(block => block.href?.startsWith('mailto:'));
 assert.equal(phone.length, 1); assert.equal(email.length, 1);
 assert.ok(phone[0].href === 'tel:' + '+1' + '626' + '214' + '8590', 'full unmasked tel digits');
 assert.equal(email[0].href, 'mailto:contact@pelicancove.org');
 assert.ok(blocks.some(block => block.text === '240 S. Garfield Ave #201 Alhambra, CA 91801'));
 assert.ok(blocks.some(block => block.text === 'Therapy Information'));
 const source = readFileSync('apps/web/src/components/public-page.tsx', 'utf8');
 assert.ok(!source.includes("path === '/contact' && <section>"));
});
