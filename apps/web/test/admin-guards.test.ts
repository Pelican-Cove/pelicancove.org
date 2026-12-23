// @vitest-environment node
import { expect, it } from 'vitest';
import { checkOrigin, readBody, ipHash, safeError, checkCsrf, clientAddress } from '../src/server/admin/guards';
const origin = 'https://www.pelicancove.org';
const addressRequest = (value: string) => new Request(origin, { headers: { 'x-forwarded-for': value } });
it('ignores spoofed left entries and counts trusted hops from right', () => {
    expect(clientAddress(addressRequest('198.51.100.8, 203.0.113.9, 203.0.113.10'), 2)).toBe('203.0.113.9');
});
it.each(['garbage', '203.0.113.8:80', 'unknown', ''])('rejects malformed client address %s', value => {
    expect(() => clientAddress(addressRequest(value), 1)).toThrow();
});
it('rejects too few trusted hops', () => {
    expect(() => clientAddress(addressRequest('203.0.113.9'), 2)).toThrow();
});
it('normalizes dotted and hex IPv4-mapped clients without sharing buckets', () => {
    const address = (value: string) => clientAddress(addressRequest(value), 1);
    expect(address('::ffff:1.2.3.4')).toBe(address('1.2.3.4'));
    expect(address('::ffff:102:304')).toBe(address('1.2.3.4'));
    expect(address('::ffff:1.2.3.4')).not.toBe(address('::ffff:5.6.7.8'));
});
it('groups equivalent IPv6 addresses by /64', () => {
    expect(clientAddress(addressRequest('2001:db8:1234:5678::1'), 1)).toBe(clientAddress(addressRequest('2001:0db8:1234:5678:ffff::2'), 1));
});
it('keeps separate clients in separate buckets', () => {
    expect(clientAddress(addressRequest('203.0.113.1'), 1)).not.toBe(clientAddress(addressRequest('203.0.113.2'), 1));
});
it.each([undefined, 'https://evil.example', 'null'])('rejects missing or wrong origin %s', value => expect(() => checkOrigin(new Request(origin, { headers: value ? { origin: value } : {} }), origin)).toThrow());
it('rejects mismatched CSRF', () => expect(() => checkCsrf('wrong', '0'.repeat(64))).toThrow());
it('rejects oversized streamed bodies', async () => { const request = new Request(origin, { method: 'POST', body: 'x'.repeat(101) }); await expect(readBody(request, 100)).rejects.toThrow(); });
it('rejects forged actor fields', async () => { await expect(readBody(new Request(origin, { method: 'POST', body: JSON.stringify({ actorId: 'forged' }) }), 100)).rejects.toThrow(); });
it('keys IP hashes; never returns raw IP', () => { expect(ipHash('a'.repeat(64), '203.0.113.1')).toMatch(/^[a-f0-9]{64}$/); expect(ipHash('a'.repeat(64), '203.0.113.1')).not.toBe(ipHash('b'.repeat(64), '203.0.113.1')); });
it('safe errors have no raw input and no store', async () => { const response = safeError(new Error('secret raw input'), 'request'); expect(response.status).toBe(503); expect(response.headers.get('cache-control')).toBe('no-store'); expect(await response.text()).not.toContain('secret'); });
