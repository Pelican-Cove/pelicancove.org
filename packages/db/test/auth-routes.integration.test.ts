import { afterAll, expect, it, vi } from 'vitest';
import { randomUUID, generateKeyPairSync, sign, createHash } from 'node:crypto';
import { GoogleOidc } from '../../../apps/web/src/server/auth/google-oidc.js';
import { authConfig } from '../../../apps/web/src/server/auth/port.js';
import { signInPage } from '../../../apps/web/src/server/auth/routes.js';
import { createClient } from '../src/client.js';
import { AuthRepository } from '../src/auth/repository.js';
import { authRoute } from '../../../apps/web/src/server/auth/routes.js';
import { requireEditor, authDatabase } from '../../../apps/web/src/server/auth/session.js';
const client = createClient(process.env.DATABASE_URL!);
const auth = new AuthRepository(client);
const origin = 'https://www.pelicancove.org';
const env = { ADMIN_AUTH_ENABLED: 'true', ADMIN_TRUSTED_PROXY_HOPS: '1', ADMIN_AUTH_ORIGIN: origin, GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', ADMIN_IP_HASH_KEY: 'b'.repeat(64) };
afterAll(async () => { vi.unstubAllEnvs(); await client.$disconnect(); await authDatabase().$disconnect(); });
function request(body: unknown, headers: Record<string, string> = {}) { return new Request(origin + '/api/admin/auth/signout', { method: 'POST', headers: { origin, 'x-forwarded-for': '203.0.113.52', ...headers }, body: JSON.stringify(body) }); }
it('anonymous traffic cannot block valid session signout', async () => {
    const editor = await client.editorUser.create({ data: { email: randomUUID() + '@pelicancove.org', authSubject: randomUUID(), role: 'editor', displayName: 'Editor', enabled: true, status: 'active' } });
    const session = await auth.createSession(editor.id, undefined, 'request');
    for (let index = 0; index < 31; index++)
        await authRoute('signin', request({}, { 'x-forwarded-for': '203.0.113.51' }), env);
    const response = await authRoute('signout', request({ csrfToken: session.csrf }, { cookie: '__Host-admin-session=' + session.token, 'x-forwarded-for': '203.0.113.51' }), env);
    expect(response.status).toBe(200);
});
it('noisy client cannot block another client signin', async () => {
    for (let index = 0; index < 31; index++)
        await authRoute('signin', request({}, { 'x-forwarded-for': '203.0.113.61' }), env);
    expect((await authRoute('signin', request({}, { 'x-forwarded-for': '203.0.113.61' }), env)).status).toBe(429);
    expect((await authRoute('signin', request({}, { 'x-forwarded-for': '203.0.113.62' }), env)).status).toBe(403);
});
it('denies forged actor headers without a session', async () => { const response = await authRoute('signout', request({}, { 'x-editor-id': randomUUID(), 'x-editor-role': 'administrator' }), env); expect(response.status).toBe(401); });
it('signout checks origin and CSRF and revokes server session', async () => {
    const editor = await client.editorUser.create({ data: { email: randomUUID() + '@pelicancove.org', authSubject: randomUUID(), role: 'editor', displayName: 'Editor', enabled: true, status: 'active' } });
    const session = await auth.createSession(editor.id, undefined, 'request');
    const cookie = '__Host-admin-session=' + session.token;
    expect((await authRoute('signout', request({ csrfToken: session.csrf }, { cookie, origin: 'https://evil.example' }), env)).status).toBe(403);
    expect((await authRoute('signout', request({ csrfToken: 'wrong' }, { cookie }), env)).status).toBe(403);
    expect((await authRoute('signout', request({ csrfToken: session.csrf }, { cookie }), env)).status).toBe(200);
    expect(await auth.session(session.token)).toBeNull();
});
it('known session denial records actor and fixed origin reason', async () => {
    const editor = await client.editorUser.create({ data: { email: randomUUID() + '@pelicancove.org', authSubject: randomUUID(), role: 'editor', displayName: 'Editor', enabled: true, status: 'active' } });
    const session = await auth.createSession(editor.id, undefined, 'known');
    const response = await authRoute('signout', request({ csrfToken: session.csrf }, { cookie: '__Host-admin-session=' + session.token, origin: 'https://evil.example' }), env);
    const row = await client.adminAuditLog.findFirst({ where: { requestId: response.headers.get('x-request-id')! } });
    expect(row).toMatchObject({ actorId: editor.id, redactedReason: 'origin', outcome: 'denied' });
});
it('signin requires same-origin CSRF before issuing browser-bound login', async () => {
    const csrf = 'x'.repeat(43);
    const cookie = '__Host-admin-csrf=' + csrf;
    expect((await authRoute('signin', request({ csrfToken: csrf }, { cookie, origin: 'https://evil.example' }), env)).status).toBe(403);
    expect((await authRoute('signin', request({ csrfToken: 'wrong' }, { cookie }), env)).status).toBe(403);
});
it('callback browser mismatch and replay fail; canonical origin prevents open redirect', async () => {
    const editor = await client.editorUser.create({ data: { email: randomUUID() + '@pelicancove.org', role: 'editor', displayName: 'Editor', enabled: true } });
    const login = await auth.createLogin('/admin');
    const url = 'https://evil.example/api/admin/auth/callback?code=code&state=' + login.state;
    const callback = vi.fn(async (url: URL) => { expect(url.origin).toBe(origin); return { email: editor.email, subject: randomUUID() }; });
    const oidc = { callback } as never;
    expect((await authRoute('callback', new Request(url, { headers: { 'x-forwarded-for': '203.0.113.53', cookie: '__Host-admin-login=wrong' } }), env, { oidc })).status).toBe(303);
    expect(callback).not.toHaveBeenCalled();
    const response = await authRoute('callback', new Request(url, { headers: { 'x-forwarded-for': '203.0.113.53', cookie: '__Host-admin-login=' + login.browser, host: 'evil.example', 'x-forwarded-host': 'evil.example' } }), env, { oidc });
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(origin + '/admin');
    expect(String(callback.mock.calls[0]?.[0])).toContain(origin);
    expect(response.headers.get('set-cookie')).toContain('HttpOnly; Secure; SameSite=Lax');
    expect((await authRoute('callback', new Request(url, { headers: { 'x-forwarded-for': '203.0.113.53', cookie: '__Host-admin-login=' + login.browser } }), env, { oidc })).status).toBe(303);
});
it('callback failure redirects to safe page and clears login cookie', async () => {
    const login = await auth.createLogin('/admin');
    const response = await authRoute('callback', new Request(origin + '/api/admin/auth/callback?state=' + login.state + '&code=code', { headers: { 'x-forwarded-for': '203.0.113.55', cookie: '__Host-admin-login=' + login.browser } }), env, { oidc: { callback: async () => { throw Object.assign(new Error(), { code: 'PROVIDER_UNAVAILABLE' }); } } as never });
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(origin + '/admin?error=unavailable');
    expect(response.headers.get('set-cookie')).toContain('__Host-admin-login=;');
});
it('real OIDC signed route flow carries secure cookies through signout', async () => {
    for (const [key, value] of Object.entries(env))
        vi.stubEnv(key, value);
    const email = randomUUID() + '@pelicancove.org';
    await auth.invite(email, 'editor', 'flow');
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const transport: typeof fetch = async (input, init) => {
        const url = String(input);
        const issuer = 'https://accounts.google.com';
        if (url.endsWith('/.well-known/openid-configuration'))
            return Response.json({ issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token', jwks_uri: issuer + '/keys', response_types_supported: ['code'], subject_types_supported: ['public'], id_token_signing_alg_values_supported: ['RS256'] });
        if (url.endsWith('/keys'))
            return Response.json({ keys: [{ ...keys.publicKey.export({ format: 'jwk' }), kid: 'flow', use: 'sig', alg: 'RS256' }] });
        const parameters = new URLSearchParams(String(init?.body));
        expect(createHash('sha256').update(parameters.get('code_verifier')!).digest('base64url')).toBe(authorization.searchParams.get('code_challenge'));
        const head = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'flow' })).toString('base64url');
        const payload = Buffer.from(JSON.stringify({ iss: issuer, aud: env.GOOGLE_CLIENT_ID, sub: randomUUID(), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300, nonce: authorization.searchParams.get('nonce'), email, email_verified: true, hd: 'pelicancove.org' })).toString('base64url');
        return Response.json({ access_token: 'unused', token_type: 'Bearer', id_token: head + '.' + payload + '.' + sign('RSA-SHA256', Buffer.from(head + '.' + payload), keys.privateKey).toString('base64url') });
    };
    const oidc = new GoogleOidc(authConfig(env)!, transport);
    const jar = new Map<string, string>();
    const carry = (response: Response) => {
        for (const value of response.headers.getSetCookie()) {
            expect(value).toMatch(/^__Host-/);
            for (const flag of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/'])
                expect(value).toContain(flag);
            const [pair] = value.split(';');
            const index = pair!.indexOf('=');
            jar.set(pair!.slice(0, index), pair!.slice(index + 1));
        }
    };
    const cookies = () => Array.from(jar).map(([key, value]) => key + '=' + value).join('; ');
    const page = await signInPage(new Request(origin + '/admin'));
    carry(page);
    const csrf = jar.get('__Host-admin-csrf');
    const start = await authRoute('signin', request({ csrfToken: csrf }, { cookie: cookies(), 'x-forwarded-for': '203.0.113.100' }), env, { oidc });
    expect(start.status).toBe(200);
    carry(start);
    const authorization = new URL((await start.json()).authorizationUrl);
    const response = await authRoute('callback', new Request(origin + '/api/admin/auth/callback?code=flow&state=' + authorization.searchParams.get('state'), { headers: { cookie: cookies(), 'x-forwarded-for': '203.0.113.100' } }), env, { oidc });
    expect(response.headers.get('location')).toBe(origin + '/admin');
    carry(response);
    const authenticated = request({ csrfToken: jar.get('__Host-admin-csrf') }, { cookie: cookies() });
    expect((await requireEditor(authenticated, 'content:read')).editorId).toBeTruthy();
    const out = await authRoute('signout', authenticated, env);
    expect(out.status).toBe(200);
    carry(out);
    await expect(requireEditor(request({}, { cookie: cookies() }), 'content:read')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
});
it('requireEditor loads enabled status and role each request', async () => {
    for (const [key, value] of Object.entries(env))
        vi.stubEnv(key, value);
    const editor = await client.editorUser.create({ data: { email: randomUUID() + '@pelicancove.org', authSubject: randomUUID(), role: 'editor', displayName: 'Editor', enabled: true, status: 'active' } });
    const session = await auth.createSession(editor.id, undefined, 'request');
    const req = request({}, { cookie: '__Host-admin-session=' + session.token });
    const authorized = await requireEditor(req, 'content:read');
    expect(JSON.stringify(authorized)).not.toContain('sessionBinding');
    expect(JSON.stringify(authorized)).not.toContain(session.token);
    expect(authorized.editorId).toBe(editor.id);
    expect(authorized.sessionBinding).toMatch(/^[a-f0-9]{64}$/);
    expect(authorized.sessionBinding).not.toBe(session.token);
    expect(() => authorized.verifyCsrf(session.csrf)).not.toThrow();
    expect(() => authorized.verifyCsrf('wrong')).toThrow();
    await expect(requireEditor(req, 'editors:manage')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await client.editorUser.update({ where: { id: editor.id }, data: { role: 'administrator' } });
    expect((await requireEditor(req, 'editors:manage')).capabilities).toContain('editors:manage');
    await client.editorUser.update({ where: { id: editor.id }, data: { enabled: false } });
    await expect(requireEditor(req, 'content:read')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
});
