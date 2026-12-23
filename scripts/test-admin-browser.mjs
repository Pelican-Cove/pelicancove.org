import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { chromium } from '../packages/e2e/node_modules/@playwright/test/index.mjs';
import { withTestDatabase } from './test-database.mjs';
await withTestDatabase(async (env) => {
    const server = spawn(process.execPath, ['apps/web/.next/standalone/apps/web/server.js'], {
        env: { ...env, PORT: '3199', HOSTNAME: '127.0.0.1', ADMIN_AUTH_ENABLED: 'true', ADMIN_TRUSTED_PROXY_HOPS: '1', ADMIN_AUTH_ORIGIN: 'https://www.pelicancove.org', GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', ADMIN_IP_HASH_KEY: 'a'.repeat(64) },
        stdio: ['ignore', 'pipe', 'pipe']
    });
    server.stdout.on('data', () => { });
    server.stderr.on('data', () => { });
    let browser;
    try {
        let ready = false;
        for (let index = 0; index < 120; index++) {
            try {
                if ((await fetch('http://127.0.0.1:3199/api/health/live')).ok) {
                    ready = true;
                    break;
                }
            }
            catch { }
            await new Promise(resolve => setTimeout(resolve, 250));
        }
        assert.ok(ready);
        browser = await chromium.launch();
        const page = await browser.newPage();
        const violations = [];
        page.on('console', message => {
            if (message.type() === 'error' && message.text().includes('Content Security Policy'))
                violations.push(message.text());
        });
        // Browser-only transport interception; no production test bypass or Google traffic.
        await page.route('**/api/admin/auth/signin', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'PROVIDER_UNAVAILABLE' } }) }));
        const response = await page.goto('http://127.0.0.1:3199/admin?error=access');
        assert.match(response.headers()['content-security-policy'], /frame-ancestors 'none'/);
        assert.equal(response.headers()['x-frame-options'], 'DENY');
        assert.equal(await page.getByRole('alert').textContent(), 'Not invited or access disabled.');
        await page.getByRole('button', { name: 'Sign in with Google Workspace' }).click();
        await page.getByRole('alert').filter({ hasText: 'Sign-in unavailable' }).waitFor();
        assert.equal(violations.length, 0);
        console.log('Admin browser CSP: 6 assertions passed; button fetch and accessible failure work.');
    }
    finally {
        await browser?.close();
        server.kill('SIGTERM');
        await once(server, 'exit');
    }
});
