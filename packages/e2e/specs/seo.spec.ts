import { expect, test } from '@playwright/test';
test('axe SEO metadata and published-only sitemap', async ({ page, request }) => {
 await page.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => route.abort());
 const response = await page.goto('/en/articles/resilience');
 expect(response?.headers()['x-robots-tag']).toBe('noindex');
 await expect(page).toHaveTitle('Resilience');
 await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.pelicancove.org/en/articles/resilience');
 await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://www.pelicancove.org/en/articles/resilience');
 expect(await page.locator('link[hreflang="es"],link[hreflang="zh-Hant"]').count()).toBe(0);
 const sitemap = await (await request.get('/sitemap.xml')).text();
 expect(sitemap).toContain('/en/articles/resilience');
 expect(sitemap).not.toMatch(/\/(es|zh|admin|api|privacy|cookies|preview)\b/);
 const robots = await (await request.get('/robots.txt')).text(); expect(robots).toContain('Disallow: /');
});
