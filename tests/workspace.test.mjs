import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('root verification is real and pinned', () => {
 const root = JSON.parse(readFileSync('package.json', 'utf8'));
 assert.equal(root.packageManager, 'pnpm@10.34.10');
 for (const name of ['build','typecheck','lint','test','test:e2e']) assert.ok(root.scripts[name] && !root.scripts[name].includes('echo'));
});
