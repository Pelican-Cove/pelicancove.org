import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
for (const width of [390, 1280]) test(`axe evidence screenshots ${width}`, async ({ page }) => {
 await page.route(/https?:\/\/[^/]*(?:google|doubleclick)[^/]*\//, route => route.abort());
 await page.setViewportSize({ width, height: 900 });
 const directory = process.env.SCREENSHOT_DIR;
 if (directory) mkdirSync(directory, { recursive: true });
 for (const [name, path] of [['home', '/en'], ['privacy', '/en/privacy'], ['cookies', '/en/cookies'], ['gone', '/artwine']]) {
  await page.goto(path!);
  await expect(page.getByRole('main')).toBeVisible();
  if (directory) {
   await page.screenshot({ path: `${directory}/${name}-${width}-viewport.png` });
   await page.screenshot({ path: `${directory}/${name}-${width}-full.png`, fullPage: true });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
 }
 await page.goto('/en');
 await page.getByRole('button', { name: 'Cookie settings', exact: true }).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 if (directory) await page.screenshot({ path: `${directory}/settings-${width}.png` });
});
