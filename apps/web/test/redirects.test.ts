import { describe, expect, it } from 'vitest';
import rows from '../../../migration/redirects.json';
import { resolveLegacyPath, safeQuery } from '../src/lib/seo/redirects';
describe('reviewed legacy map', () => {
 it('serves all 61 rows with exact disposition', () => {
  expect(rows).toHaveLength(61);
  for (const row of rows) {
   expect(resolveLegacyPath(row.sourcePath)).toEqual(row.status === 301 ? { status: 301, target: row.targetPath } : { status: 410 });
   expect(resolveLegacyPath(`${row.sourcePath === '/' ? '' : row.sourcePath.toUpperCase()}/?email=private`)).toEqual(resolveLegacyPath(row.sourcePath));
   if (row.targetPath) expect(resolveLegacyPath(row.targetPath)).toBeNull();
  }
 });
 it('normalizes once and never touches reserved paths', () => {
  expect(resolveLegacyPath('/%63ONTACT/')).toEqual({ status: 301, target: '/en/contact' });
  for (const path of ['/api/contact', '/admin', '/_next/contact', '/media/contact', '/sitemap.xml', '/robots.txt', '//evil.test', '/%2fcontact', '/%2563ontact', '/%xx']) expect(resolveLegacyPath(path)).toBeNull();
 });
 it('retains only bounded numeric pagination', () => {
  expect(safeQuery(new URLSearchParams('page=2&email=x&next=https://evil.test&utm_source=x'))).toBe('?page=2');
  expect(safeQuery(new URLSearchParams('page=private'))).toBe('');
 });
});
