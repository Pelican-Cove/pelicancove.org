import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
for (const path of ['/en', '/en/articles/resilience', '/en/team', '/en/contact', '/en/cookies']) test(`axe ${path}`, async ({ page }) => {
 await page.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => route.abort());
 await page.goto(path);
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
