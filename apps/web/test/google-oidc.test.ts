// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { GoogleOidc } from '../src/server/auth/google-oidc';
const issuer = 'https://accounts.google.com';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const config = { origin: 'https://www.pelicancove.org', clientId: 'test-client', clientSecret: 'fake-secret', ipKey: 'a'.repeat(64), trustedHops: 1 };
let claims: Record<string, unknown>;
let badSignature = false;
let wrongVerifier = false;
let calls: string[] = [];
const transport: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/.well-known/openid-configuration'))
        return Response.json({ issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token', jwks_uri: issuer + '/keys', response_types_supported: ['code'], subject_types_supported: ['public'], id_token_signing_alg_values_supported: ['RS256'] });
    if (url.endsWith('/keys'))
        return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', use: 'sig', alg: 'RS256' }] });
    if (url.endsWith('/token')) {
        const params = new URLSearchParams(String(init?.body));
        if (wrongVerifier || params.get('code_verifier') !== 'verifier')
            return Response.json({ error: 'invalid_grant' }, { status: 400 });
        const head = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test' })).toString('base64url');
        const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
        const signature = sign('RSA-SHA256', Buffer.from(head + '.' + payload), badSignature ? other.privateKey : privateKey).toString('base64url');
        return Response.json({ access_token: 'unused', token_type: 'Bearer', id_token: head + '.' + payload + '.' + signature });
    }
    throw new Error('Unmatched network');
};
beforeAll(() => { expect(process.versions.node).toMatch(/^22\./); });
function reset() { claims = { iss: issuer, aud: config.clientId, sub: 'subject', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300, nonce: 'nonce', email: 'editor@pelicancove.org', email_verified: true, hd: 'pelicancove.org' }; badSignature = false; wrongVerifier = false; calls = []; }
it.each([new TypeError('fetch failed'), new DOMException('timeout', 'TimeoutError')])('classifies transport failure as provider unavailable', async (error) => {
    await expect(new GoogleOidc(config, async () => { throw error; }).callback(new URL(config.origin + '/api/admin/auth/callback?code=code&state=state'), { state: 'state', nonce: 'nonce', verifier: 'verifier' })).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
});
it.each(['invalid_client', 'unauthorized_client'])('classifies token configuration error %s without provider body', async (error) => {
    const mocked: typeof fetch = async (input, init) => String(input).endsWith('/token')
        ? Response.json({ error, error_description: 'private-provider-detail' }, { status: 401 })
        : transport(input, init);
    await expect(new GoogleOidc(config, mocked).callback(new URL(config.origin + '/api/admin/auth/callback?code=code&state=state'), { state: 'state', nonce: 'nonce', verifier: 'verifier' })).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE', reason: 'provider_configuration', message: 'PROVIDER_UNAVAILABLE' });
});
it('verifies signed ID token and PKCE through pinned library on Node 22', async () => { reset(); const oidc = new GoogleOidc(config, transport); const identity = await oidc.callback(new URL(config.origin + '/api/admin/auth/callback?code=code&state=state'), { state: 'state', nonce: 'nonce', verifier: 'verifier' }); expect(identity.subject).toBe('subject'); expect(calls.some(url => url.endsWith('/keys'))).toBe(true); });
it.each([{ iss: 'https://evil.example' }, { aud: 'wrong' }, { exp: 1 }, { exp: undefined }, { nonce: 'wrong' }, { nonce: undefined }, { email_verified: false }, { hd: 'evil.org' }, { hd: undefined }, { sub: undefined }])('rejects signed claim failure %j', async (change) => { reset(); claims = { ...claims, ...change }; await expect(new GoogleOidc(config, transport).callback(new URL(config.origin + '/api/admin/auth/callback?code=code&state=state'), { state: 'state', nonce: 'nonce', verifier: 'verifier' })).rejects.toThrow(); });
it('rejects invalid signature', async () => { reset(); badSignature = true; await expect(new GoogleOidc(config, transport).callback(new URL(config.origin + '/api/admin/auth/callback?code=code&state=state'), { state: 'state', nonce: 'nonce', verifier: 'verifier' })).rejects.toThrow(); });
it('rejects state mismatch before token exchange', async () => { reset(); await expect(new GoogleOidc(config, transport).callback(new URL(config.origin + '/api/admin/auth/callback?code=code&state=wrong'), { state: 'state', nonce: 'nonce', verifier: 'verifier' })).rejects.toThrow(); expect(calls.some(url => url.endsWith('/token'))).toBe(false); });
it('rejects PKCE mismatch', async () => { reset(); wrongVerifier = true; await expect(new GoogleOidc(config, transport).callback(new URL(config.origin + '/api/admin/auth/callback?code=code&state=state'), { state: 'state', nonce: 'nonce', verifier: 'verifier' })).rejects.toThrow(); });
it('authorization request carries state nonce and S256 challenge', async () => { reset(); const url = await new GoogleOidc(config, transport).authorization({ state: 'state', nonce: 'nonce', verifier: 'verifier' }); expect(url.searchParams.get('code_challenge_method')).toBe('S256'); expect(url.searchParams.get('state')).toBe('state'); expect(url.searchParams.get('nonce')).toBe('nonce'); expect(url.searchParams.get('redirect_uri')).toBe(config.origin + '/api/admin/auth/callback'); });
