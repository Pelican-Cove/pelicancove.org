import { expect, test } from '@playwright/test';
test('public shell and liveness remain available', async ({ page }) => {
 await page.goto('/');
 await expect(page.getByRole('heading', { name: 'Pelican Cove Counseling Center' })).toBeVisible();
 await page.keyboard.press('Tab');
 await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
 const health = await page.request.get('/api/health/live');
 expect(health.status()).toBe(200);
 expect(await health.json()).toEqual({ status: 'ok' });
});
