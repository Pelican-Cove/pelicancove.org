import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
function sources(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? sources(`${dir}/${e.name}`) : /\.[cm]?[jt]sx?$/.test(e.name) ? [`${dir}/${e.name}`] : []); }
export function assertServerBoundary(source) {
 if (/^\s*['"]use client['"]/m.test(source) && /(?:@pelicancove\/db|packages\/db|generated\/prisma)/.test(source)) throw new Error('Client component imports database');
}
test('client database imports are rejected', () => {
 assert.throws(() => assertServerBoundary(`'use client';\nimport { createClient } from '@pelicancove/db';`));
 for (const file of [...sources('apps/web/src'), ...sources('packages/ui/src')]) assert.doesNotThrow(() => assertServerBoundary(readFileSync(file, 'utf8')), file);
});
test('only bounded factory can import model adapter in web source', () => {
 for (const file of sources('apps/web/src')) {
  if (file === 'apps/web/src/server/providers/admin-model.ts') continue;
  assert.doesNotMatch(readFileSync(file, 'utf8'), /@anthropic-ai\/sdk|@pelicancove\/admin-agent\/server|provider\/anthropic/);
 }
});
test('client components cannot import model runtime or server configuration', () => {
 for (const file of [...sources('apps/web/src'), ...sources('packages/ui/src')]) {
  const text = readFileSync(file, 'utf8');
  if (/^\s*['"]use client['"]/m.test(text)) assert.doesNotMatch(text, /@anthropic-ai\/sdk|@pelicancove\/admin-agent(?:['"]|\/server)|server\/providers|ANTHROPIC_API_KEY|ADMIN_AI_/);
 }
});
