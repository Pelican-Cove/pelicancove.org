import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
