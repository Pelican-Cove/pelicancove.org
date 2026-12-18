import { withTestDatabase, command } from './test-database.mjs';
await withTestDatabase(env => command(['--filter', '@pelicancove/db', 'test:integration'], env));
