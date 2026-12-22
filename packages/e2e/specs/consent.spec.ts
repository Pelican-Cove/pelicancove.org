import { expect, test } from '@playwright/test';

test('no Google traffic before choice or after reject', async ({ page }) => {
 const calls: string[] = [];
 await page.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => route.abort());
 page.on('request', request => { if (/google-analytics|googletagmanager|doubleclick/.test(request.url())) calls.push(request.url()); });
 await page.goto('/en');
 expect(calls).toEqual([]);
 await expect(page.getByRole('link', { name: 'Read about cookies', exact: true })).toHaveAttribute('href', '/en/cookies');
 const banner = page.getByRole('region', { name: 'Cookie choices' });
 await expect(banner).toBeInViewport();
 await page.getByRole('button', { name: 'Reject optional cookies', exact: true }).click();
 await page.reload();
 await expect(page.getByRole('button', { name: 'Cookie settings', exact: true })).toBeVisible();
 expect(calls).toEqual([]);
});
test('accept loads once; withdrawal clears cookies and reload stays silent', async ({ page, context }) => {
 const calls: string[] = [];
 await context.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, async route => { calls.push(route.request().url()); await route.fulfill({ contentType: 'text/javascript', body: '' }); });
 await page.goto('/en');
 expect(calls).toEqual([]);
 await page.getByRole('button', { name: 'Accept optional cookies', exact: true }).click();
 await expect(page.locator('#pelican-analytics')).toHaveCount(1);
 expect(calls).toHaveLength(1);
 await context.addCookies([{ name: '_ga', value: 'test', url: 'http://127.0.0.1:3100' }]);
 await page.getByRole('button', { name: 'Cookie settings', exact: true }).click();
 await page.getByRole('dialog').getByRole('button', { name: 'Reject optional cookies' }).click();
 await expect(page.locator('#pelican-analytics')).toHaveCount(0);
 await page.reload();
 expect(calls).toHaveLength(1);
 expect((await context.cookies()).filter(cookie => cookie.name.startsWith('_ga'))).toEqual([]);
});
test('cross-tab rejection stops loaded runtime in other tab', async ({ page, context }) => {
 await context.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => route.fulfill({ contentType: 'text/javascript', body: '' }));
 await page.goto('/en');
 await page.getByRole('button', { name: 'Accept optional cookies', exact: true }).click();
 const other = await context.newPage(); await other.goto('/en');
 await expect(other.locator('#pelican-analytics')).toHaveCount(1);
 await page.getByRole('button', { name: 'Cookie settings', exact: true }).click();
 await page.getByRole('dialog').getByRole('button', { name: 'Reject optional cookies' }).click();
 await expect(other.locator('#pelican-analytics')).toHaveCount(0);
});
for (const invalid of ['expired', 'version']) test(`${invalid} consent reprompts without Google`, async ({ page, context }) => {
 const calls: string[] = [];
 await context.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => { calls.push(route.request().url()); return route.abort(); });
 await page.goto('/en');
 await page.evaluate(kind => {
  const chosenAt = kind === 'expired' ? Date.now() - 181 * 86400000 : Date.now();
  localStorage.setItem('pelican-cove-consent', JSON.stringify({ version: kind === 'version' ? 0 : 1, analytics: true, chosenAt, expiresAt: chosenAt + 180 * 86400000 }));
 }, invalid);
 await page.reload();
 await expect(page.getByRole('region', { name: 'Cookie choices' })).toBeVisible();
 expect(calls).toEqual([]);
});
test('storage unavailable keeps analytics off', async ({ page, context }) => {
 const calls: string[] = [];
 await context.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => { calls.push(route.request().url()); return route.abort(); });
 await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('unavailable'); }; });
 await page.goto('/en'); await page.getByRole('button', { name: 'Accept optional cookies', exact: true }).click();
 await expect(page.getByRole('region', { name: 'Cookie choices' })).toBeVisible();
 expect(calls).toEqual([]);
});
for (const target of ['/en?private=value', '/en#private', '/admin', '/en/preview']) test(`unsafe history transition disables runtime synchronously ${target}`, async ({ page, context }) => {
 await context.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => route.fulfill({ contentType: 'text/javascript', body: '' }));
 await page.goto('/en'); await page.getByRole('button', { name: 'Accept optional cookies', exact: true }).click();
 await expect(page.locator('#pelican-analytics')).toHaveCount(1);
 expect(await page.evaluate(url => { history.pushState({}, '', url); return Reflect.get(window, 'ga-disable-G-TEST123'); }, target)).toBe(true);
 await expect(page.locator('#pelican-analytics')).toHaveCount(0);
});
