import { expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('../src/server/content/queries', () => ({ resolvePublicRoute: async () => { throw new Error('private database failure'); } }));
import { proxy } from '../src/proxy';
it('returns useful non-indexable 503 without private DB error', async () => {
 const response = await proxy(new NextRequest('http://localhost/en'));
 expect(response.status).toBe(503);
 expect(response.headers.get('cache-control')).toBe('no-store');
 expect(response.headers.get('x-robots-tag')).toBe('noindex');
 const text = await response.text(); expect(text).toContain('temporarily unavailable'); expect(text).not.toContain('private database');
});
