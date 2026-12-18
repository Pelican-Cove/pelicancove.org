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
