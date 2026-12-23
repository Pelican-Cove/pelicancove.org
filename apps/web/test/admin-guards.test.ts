// @vitest-environment node
import { expect, it } from 'vitest';
import { checkOrigin, readBody, ipHash, safeError, checkCsrf } from '../src/server/admin/guards';
const origin='https://www.pelicancove.org';
it.each([undefined,'https://evil.example','null'])('rejects missing or wrong origin %s', value=>expect(()=>checkOrigin(new Request(origin,{headers:value?{origin:value}:{}}),origin)).toThrow());
it('rejects mismatched CSRF',()=>expect(()=>checkCsrf('wrong','0'.repeat(64))).toThrow());
it('rejects oversized streamed bodies',async()=>{ const request=new Request(origin,{method:'POST',body:'x'.repeat(101)}); await expect(readBody(request,100)).rejects.toThrow(); });
it('rejects forged actor fields',async()=>{ await expect(readBody(new Request(origin,{method:'POST',body:JSON.stringify({actorId:'forged'})}),100)).rejects.toThrow(); });
it('keys IP hashes; never returns raw IP',()=>{ expect(ipHash('a'.repeat(64),'203.0.113.1')).toMatch(/^[a-f0-9]{64}$/); expect(ipHash('a'.repeat(64),'203.0.113.1')).not.toBe(ipHash('b'.repeat(64),'203.0.113.1')); });
it('safe errors have no raw input and no store',async()=>{const response=safeError(new Error('secret raw input'),'request'); expect(response.status).toBe(503);expect(response.headers.get('cache-control')).toBe('no-store');expect(await response.text()).not.toContain('secret');});
