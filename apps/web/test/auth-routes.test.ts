// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { authRoute } from '../src/server/auth/routes';
it('sign-in unavailable with missing config without DB access',async()=>{const response=await authRoute('signin',new Request('https://www.pelicancove.org/api/admin/auth/signin',{method:'POST'}),{});expect(response.status).toBe(503);expect(response.headers.get('cache-control')).toBe('no-store');});
it('does not trust identity headers',async()=>{const response=await authRoute('signout',new Request('https://www.pelicancove.org/api/admin/auth/signout',{method:'POST',headers:{'x-editor-id':'forged','x-editor-role':'administrator'}}),{});expect(response.status).toBe(503);});
it('production test auth always unavailable',async()=>{vi.stubEnv('NODE_ENV','production');try{const response=await authRoute('signin',new Request('https://www.pelicancove.org/api/admin/auth/signin'),{TEST_AUTH:'1'});expect(response.status).toBe(503);}finally{vi.unstubAllEnvs();}});
