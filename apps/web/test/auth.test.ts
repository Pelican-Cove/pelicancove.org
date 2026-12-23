// @vitest-environment node
import { expect, it } from 'vitest';
import { authConfig, returnPath, validateWorkspaceClaims } from '../src/server/auth/port';
const valid = { ADMIN_AUTH_ENABLED: 'true', ADMIN_TRUSTED_PROXY_HOPS: '1', ADMIN_AUTH_ORIGIN: 'https://www.pelicancove.org', GOOGLE_CLIENT_ID: 'test.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'test-secret', ADMIN_IP_HASH_KEY: 'a'.repeat(64) };
it.each([undefined, '0', '-1', '1.5', '11', 'garbage'])('requires explicit trusted hop configuration %s', value => expect(authConfig({ ...valid, ADMIN_TRUSTED_PROXY_HOPS: value })).toBeNull());
it('fails closed with missing configuration', () => expect(authConfig({})).toBeNull());
it.each(Object.keys(valid))('fails closed when %s missing', key => expect(authConfig({ ...valid, [key]: undefined })).toBeNull());
it.each(['http://www.pelicancove.org', 'https://www.pelicancove.org/path', 'https://user:pass@www.pelicancove.org', 'https://www.pelicancove.org?x=1'])('rejects invalid canonical origin %s', origin => expect(authConfig({ ...valid, ADMIN_AUTH_ORIGIN: origin })).toBeNull());
it('accepts configured HTTPS origin without consulting request headers', () => expect(authConfig(valid)?.origin).toBe(valid.ADMIN_AUTH_ORIGIN));
it.each(['production', 'development'])('refuses test auth in %s', mode => expect(authConfig({ ...valid, NODE_ENV: mode, TEST_AUTH: '1' })).toBeNull());
it.each(['/admin', '/admin/preview', 'https://evil.example', '//evil.example', '/admin?next=evil', '/\\evil.example', '/admin/../en'])('allowlists return path %s', value => expect(returnPath(value)).toBe('/admin'));
const claims = { iss: 'https://accounts.google.com', aud: valid.GOOGLE_CLIENT_ID, sub: 'subject', exp: Math.floor(Date.now() / 1000) + 300, nonce: 'nonce', email: 'editor@pelicancove.org', email_verified: true, hd: 'pelicancove.org' };
it('accepts verified workspace claims after library verification', () => expect(validateWorkspaceClaims(claims, valid.GOOGLE_CLIENT_ID, 'nonce').subject).toBe('subject'));
it.each([{ iss: 'evil' }, { aud: 'evil' }, { sub: '' }, { exp: 0 }, { exp: undefined }, { nonce: 'wrong' }, { nonce: undefined }, { email_verified: false }, { email_verified: 'true' }, { hd: 'evil.org' }, { hd: undefined }, { hd: 'PELICANCOVE.ORG' }, { email: 'editor@evil.org' }])('rejects claim failure %j', change => expect(() => validateWorkspaceClaims({ ...claims, ...change }, valid.GOOGLE_CLIENT_ID, 'nonce')).toThrow());
