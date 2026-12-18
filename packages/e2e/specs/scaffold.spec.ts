import { expect, test } from '@playwright/test';
test('home heading and keyboard button focus', async ({ page }) => {
 await page.goto('/');
 await expect(page.getByRole('heading', { name: 'Pelican Cove Counseling Center' })).toBeVisible();
 await page.keyboard.press('Tab');
 await expect(page.getByRole('button', { name: 'Contact us' })).toBeFocused();
 const health = await page.request.get('/api/health/live');
 expect(health.status()).toBe(200);
 expect(await health.json()).toEqual({ status: 'ok' });
});
