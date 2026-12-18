import { withTestDatabase, command } from './test-database.mjs';
await withTestDatabase(env => {
 command(['--filter', '@pelicancove/db', 'seed:test'], env);
 command(['--filter', '@pelicancove/e2e', 'test:e2e'], env);
});
