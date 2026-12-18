import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const dirs = ['apps/web', 'packages/db', 'packages/admin-agent', 'packages/ui', 'packages/e2e'];
test('workspace dependencies are exact and public; runtime suites exist', () => {
 for (const dir of dirs) {
  const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  for (const script of ['lint','typecheck']) assert.ok(pkg.scripts[script]);
  for (const [name, version] of Object.entries({...pkg.dependencies, ...pkg.devDependencies})) {
   assert.ok(!name.startsWith('@cc/'));
   assert.match(version, /^(workspace:\*|\d+\.\d+\.\d+)$/);
  }
  assert.ok(readdirSync(`${dir}/${dir.endsWith('e2e') ? 'specs' : 'test'}`).length > 0);
 }
 const env = readFileSync('.env.example', 'utf8');
 assert.ok(!env.includes('NEXT_PUBLIC_ANTHROPIC'));
});
