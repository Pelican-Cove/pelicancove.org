import { expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('../src/server/content/queries', () => ({ resolvePublicRoute: async () => { throw new Error('private database failure'); } }));
import { proxy } from '../src/proxy';
it('redirect works with DB unavailable and ignores attacker Host', async () => {
 const response = await proxy(new NextRequest('http://internal.invalid/about-1', { headers: { host: 'attacker.example', 'x-forwarded-host': 'attacker.example' } }));
 expect(response.status).toBe(301);
 expect(response.headers.get('location')).toBe('https://www.pelicancove.org/en/about');
});
it('returns useful non-indexable 503 without private DB error', async () => {
 const response = await proxy(new NextRequest('http://localhost/en'));
 expect(response.status).toBe(503);
 expect(response.headers.get('cache-control')).toBe('no-store');
 expect(response.headers.get('x-robots-tag')).toBe('noindex');
 const text = await response.text(); expect(text).toContain('temporarily unavailable'); expect(text).not.toContain('private database');
});
