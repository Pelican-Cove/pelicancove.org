import { expect, test } from '@playwright/test';
import rows from '../../../migration/redirects.json' with { type: 'json' };
test('all 61 legacy dispositions serve without chains', async ({ request }) => {
 for (const row of rows) {
  for (const variant of [row.sourcePath.toUpperCase(), row.sourcePath === '/' ? '/' : `${row.sourcePath}/`]) expect((await request.get(variant, { maxRedirects: 0 })).status()).toBe(row.status);
  const response = await request.get(row.sourcePath, { maxRedirects: 0, headers: { 'x-forwarded-host': 'attacker.example', 'x-forwarded-proto': 'http' } });
  expect(response.status(), row.sourcePath).toBe(row.status);
  if (row.status === 301) {
   expect(new URL(response.headers().location!, 'https://www.pelicancove.org').pathname).toBe(row.targetPath);
   expect((await request.get(row.targetPath!, { maxRedirects: 0 })).status()).toBe(200);
  } else {
   expect(await response.text()).toContain('Crisis resources');
  }
 }
});
