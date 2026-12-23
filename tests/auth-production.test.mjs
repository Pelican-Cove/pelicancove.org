import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
test('production build guard rejects all test auth flags', () => {
    for (const key of ['TEST_AUTH', 'ADMIN_TEST_AUTH', 'AUTH_TEST_MODE']) {
        const result = spawnSync(process.execPath, ['scripts/check-auth-build.mjs'], { encoding: 'utf8', env: { ...process.env, NODE_ENV: 'production', [key]: '1' } });
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /Test authentication is forbidden/);
    }
});
