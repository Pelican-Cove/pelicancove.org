// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { authRoute, signInPage } from '../src/server/auth/routes';
it('admin HTML uses nonce CSP, frame protection and accessible error; CSRF lasts twelve hours', async () => {
    const env = { ADMIN_AUTH_ENABLED: 'true', ADMIN_TRUSTED_PROXY_HOPS: '1', ADMIN_AUTH_ORIGIN: 'https://www.pelicancove.org', GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', ADMIN_IP_HASH_KEY: 'a'.repeat(64) };
    for (const [key, value] of Object.entries(env))
        vi.stubEnv(key, value);
    try {
        const response = await signInPage(new Request(env.ADMIN_AUTH_ORIGIN + '/admin?error=%3Cscript%3E'));
        const html = await response.text();
        const nonce = /<script nonce="([^"]+)"/.exec(html)?.[1];
        expect(nonce).toBeTruthy();
        expect(response.headers.get('content-security-policy')).toContain("'nonce-" + nonce + "'");
        expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
        expect(response.headers.get('x-frame-options')).toBe('DENY');
        expect(response.headers.get('set-cookie')).toContain('Max-Age=43200');
        expect(html).toContain('role="alert"');
        expect(html).not.toContain('<script>');
    }
    finally {
        vi.unstubAllEnvs();
    }
});
it('shows only fixed callback failure messages', async () => {
    const env = { ADMIN_AUTH_ENABLED: 'true', ADMIN_TRUSTED_PROXY_HOPS: '1', ADMIN_AUTH_ORIGIN: 'https://www.pelicancove.org', GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', ADMIN_IP_HASH_KEY: 'a'.repeat(64) };
    for (const [key, value] of Object.entries(env))
        vi.stubEnv(key, value);
    try {
        const response = await signInPage(new Request(env.ADMIN_AUTH_ORIGIN + '/admin?error=access'));
        expect(await response.text()).toContain('Not invited or access disabled.');
    }
    finally {
        vi.unstubAllEnvs();
    }
});
it('callback unavailable clears login cookie even with missing config', async () => {
    const response = await authRoute('callback', new Request('https://www.pelicancove.org/api/admin/auth/callback'), {});
    expect(response.status).toBe(503);
    expect(response.headers.get('set-cookie')).toContain('__Host-admin-login=;');
});
it('sign-in unavailable with missing config without DB access', async () => { const response = await authRoute('signin', new Request('https://www.pelicancove.org/api/admin/auth/signin', { method: 'POST' }), {}); expect(response.status).toBe(503); expect(response.headers.get('cache-control')).toBe('no-store'); });
it('does not trust identity headers', async () => { const response = await authRoute('signout', new Request('https://www.pelicancove.org/api/admin/auth/signout', { method: 'POST', headers: { 'x-editor-id': 'forged', 'x-editor-role': 'administrator' } }), {}); expect(response.status).toBe(503); });
it('production test auth always unavailable', async () => { vi.stubEnv('NODE_ENV', 'production'); try {
    const response = await authRoute('signin', new Request('https://www.pelicancove.org/api/admin/auth/signin'), { TEST_AUTH: '1' });
    expect(response.status).toBe(503);
}
finally {
    vi.unstubAllEnvs();
} });
