import assert from 'node:assert/strict';
import { withTestDatabase } from '../scripts/test-database.mjs';
import { importContent } from '../scripts/import-content.mjs';
await withTestDatabase(async env => {
 const { createClient } = await import('../packages/db/dist/src/index.js');
 const client = createClient(env.DATABASE_URL);
 const sentinel = await client.editorUser.create({ data: { email: 'existing@pelicancove.org', displayName: 'Existing record', authSubject: 'test:existing', status: 'active', enabled: true, role: 'administrator' } });
 const first = await importContent(env.DATABASE_URL);
 assert.equal(first.imported, 40); assert.equal(first.entityCount, 40); assert.equal(first.versionCount, 40);
 const second = await importContent(env.DATABASE_URL);
 assert.equal(second.imported, 0); assert.equal(second.unchanged, 40);
 assert.equal(second.entityCount, first.entityCount); assert.equal(second.versionCount, first.versionCount);
 assert.deepEqual(second.reviewRequired, []);
 assert.deepEqual(await client.editorUser.findUnique({ where: { id: sentinel.id } }), sentinel);
 await client.$disconnect();
 console.log(JSON.stringify({ first, second, existingDataPreserved: true }, null, 2));
});
