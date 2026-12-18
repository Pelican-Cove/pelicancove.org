import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTestDatabase } from '../scripts/test-database.mjs';
test('test lifecycle refuses every non-isolated database name', () => {
 for (const name of ['production', 'pelicancove', 'pelicancove_test_', 'pelicancove_test_x%2Fy']) assert.throws(() => assertTestDatabase(`postgresql://localhost/${name}`));
 assert.doesNotThrow(() => assertTestDatabase('postgresql://localhost/pelicancove_test_safe'));
});
