import { withTestDatabase, command } from './test-database.mjs';
import { importContent } from './import-content.mjs';
process.env.PUBLIC_SITE_ORIGIN = 'http://127.0.0.1:3100';
process.env.ADMIN_AUTH_MODE = 'test';
process.env.GA_MEASUREMENT_ID = 'G-TEST123';
await withTestDatabase(env => {
 command(['--filter', '@pelicancove/db', 'seed:test'], env);
 command(['--filter', '@pelicancove/e2e', 'exec', 'playwright', 'test', '--grep-invert', 'all 61 legacy|axe'], env);
});
await withTestDatabase(async env => {
 await importContent(env.DATABASE_URL);
 command(['--filter', '@pelicancove/e2e', 'exec', 'playwright', 'test', '--grep', 'all 61 legacy|axe', '--workers', '1'], env);
});
