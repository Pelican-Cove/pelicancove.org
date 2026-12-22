import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
// Visual evidence only; behaviour and axe coverage live in consent/accessibility specs.
for (const width of process.env.SCREENSHOT_DIR ? [390, 1280] : []) test(`axe visual evidence screenshots ${width}`, async ({ page }) => {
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
 console.log(`banner ${width}: ${JSON.stringify(await page.getByRole('region', { name: 'Cookie choices' }).boundingBox())}; viewport=900`);
 await page.getByRole('button', { name: 'Reject optional cookies', exact: true }).click();
 if (directory) await page.screenshot({ path: `${directory}/home-after-choice-${width}.png` });
 await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
 if (directory) await page.screenshot({ path: `${directory}/footer-${width}.png` });
 await page.getByRole('button', { name: 'Cookie settings', exact: true }).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 if (directory) await page.screenshot({ path: `${directory}/settings-${width}.png` });
});
