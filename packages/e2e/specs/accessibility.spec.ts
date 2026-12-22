import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
test('axe compact banner and footer settings placement', async ({ page }) => {
 await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/en');
 const banner = page.getByRole('region', { name: 'Cookie choices' });
 await expect(banner).toBeVisible();
 expect((await banner.boundingBox())!.height / 844).toBeLessThan(0.35);
 await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Cookie settings', exact: true })).toHaveCount(1);
 await expect(page.getByRole('button', { name: 'Manage cookies', exact: true })).toHaveCount(0);
});
for (const path of ['/en', '/en/articles/resilience', '/en/team', '/en/contact', '/en/cookies', '/artwine']) test(`axe ${path}`, async ({ page }) => {
 await page.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => route.abort());
 const response = await page.goto(path);
 if (path === '/artwine') {
  expect(response?.status()).toBe(410);
  expect(response?.headers()['x-robots-tag']).toBe('noindex');
  for (const width of [320, 390, 1280]) {
   await page.setViewportSize({ width, height: 844 });
   expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.getByRole('link', { name: 'Cookie settings on our Cookies page' }).click();
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Cookie settings', exact: true })).toBeVisible();
  await page.goto(path);
 }
 expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
 if (path === '/en/cookies') {
  const settings = page.getByRole('button', { name: 'Cookie settings', exact: true });
  await settings.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape'); await expect(settings).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Accept optional cookies' })).toBeFocused();
  await page.keyboard.press('Tab'); await expect(page.getByRole('dialog').getByRole('button', { name: 'Reject optional cookies' })).toBeFocused();
  await page.keyboard.press('Tab'); await expect(page.getByRole('button', { name: 'Close settings' })).toBeFocused();
  await page.keyboard.press('Enter'); await expect(settings).toBeFocused();
 }
});
