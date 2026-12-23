import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { withTestDatabase } from './test-database.mjs';
await withTestDatabase(async (env) => {
    const server = spawn(process.execPath, ['apps/web/.next/standalone/apps/web/server.js'], { env: { ...env, PORT: '3198', HOSTNAME: '127.0.0.1', ADMIN_AUTH_ENABLED: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });
    server.stdout.on('data', () => { });
    server.stderr.on('data', () => { });
    try {
        let ready = false;
        for (let i = 0; i < 120; i++) {
            try {
                if ((await fetch('http://127.0.0.1:3198/api/health/live')).ok) {
                    ready = true;
                    break;
                }
            }
            catch { }
            await new Promise(resolve => setTimeout(resolve, 250));
        }
        assert.ok(ready);
        assert.equal((await fetch('http://127.0.0.1:3198/api/health/ready')).status, 200);
        assert.equal((await fetch('http://127.0.0.1:3198/admin')).status, 503);
        for (const route of ['signin', 'signout'])
            assert.equal((await fetch('http://127.0.0.1:3198/api/admin/auth/' + route, { method: 'POST' })).status, 503);
        assert.equal((await fetch('http://127.0.0.1:3198/api/admin/auth/callback?code=fake&state=fake')).status, 503);
        console.log('Standalone auth/readiness smoke: 6 assertions passed; no external provider calls');
    }
    finally {
        server.kill('SIGTERM');
        await once(server, 'exit');
    }
});
