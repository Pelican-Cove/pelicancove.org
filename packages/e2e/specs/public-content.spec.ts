import process from 'node:process';
import { expect, test } from '@playwright/test';
test('root redirects to published English home with accessible navigation', async ({ page }) => {
 await page.goto('/');
 await expect(page).toHaveURL(/\/en$/);
 await expect(page.getByRole('heading', { level: 1, name: 'Pelican Cove Counseling Center' })).toBeVisible();
 await page.keyboard.press('Tab');
 await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(page.locator('main')).toBeFocused();
 const nav = page.getByRole('navigation', { name: 'Main navigation' });
 for (const name of ['Home', 'About', 'Our Team', 'Contact', 'Events', 'Workshops', 'Donate']) await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
 await nav.getByRole('link', { name: 'Contact', exact: true }).click();
 await expect(page.getByRole('main').getByRole('link', { name: '(626) 214-8590' })).toHaveAttribute('href', 'tel:+16262148590');
});
for (const locale of ['es', 'zh']) test(`${locale} unavailable, no English fallback indexing`, async ({ page }) => {
 await page.goto(`/${locale}`);
 await expect(page.getByRole('heading', { name: 'Translation unavailable' })).toBeVisible();
 await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
 await expect(page.locator('html')).toHaveAttribute('lang', locale === 'zh' ? 'zh-Hant' : 'es');
 await expect(page.locator('link[hreflang]')).toHaveCount(0);
 await page.goto(`/${locale}/about`);
 await expect(page.getByRole('heading', { name: 'Translation unavailable' })).toBeVisible();
});
test('unknown locale returns HTTP 404', async ({ page }) => {
 const response = await page.goto('/fr'); expect(response?.status()).toBe(404);
});
for (const width of [320, 390, 1280]) test(`home has no overflow at ${width}`, async ({ page }) => {
 await page.setViewportSize({ width, height: 900 }); await page.goto('/en');
 await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(image => image.decode())); });
 const measurement = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, viewport: innerWidth }));
 console.log(`overflow ${width}: ${JSON.stringify(measurement)}`);
 await expect(page.getByRole('img', { name: 'Abstract blue waves and orange sun' })).toBeVisible();
 expect(measurement.scroll).toBeLessThanOrEqual(measurement.client);
 expect(measurement.scroll).toBeLessThanOrEqual(measurement.viewport);
 if (process.env.PUBLIC_SCREENSHOT_DIR && [390, 1280].includes(width)) await page.screenshot({ path: `${process.env.PUBLIC_SCREENSHOT_DIR}/home-${width}.png`, fullPage: true });
 if (width < 768) {
  const menu = page.getByRole('button', { name: 'Menu' }); await menu.focus(); await page.keyboard.press('Enter');
  await page.keyboard.press('Tab'); await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home', exact: true })).toBeFocused();
 }
});
