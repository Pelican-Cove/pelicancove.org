import { afterAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient } from '../src/client.js';
import { AuthRepository } from '../src/auth/repository.js';
import { authRoute } from '../../../apps/web/src/server/auth/routes.js';
import { requireEditor, authDatabase } from '../../../apps/web/src/server/auth/session.js';
const client=createClient(process.env.DATABASE_URL!);const auth=new AuthRepository(client);
const origin='https://www.pelicancove.org';
const env={ADMIN_AUTH_ENABLED:'true',ADMIN_AUTH_ORIGIN:origin,GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',ADMIN_IP_HASH_KEY:'b'.repeat(64)};
afterAll(async()=>{vi.unstubAllEnvs();await client.$disconnect();await authDatabase().$disconnect();});
function request(body:unknown,headers:Record<string,string>={}){return new Request(origin+'/api/admin/auth/signout',{method:'POST',headers:{origin,...headers},body:JSON.stringify(body)});}
it('denies forged actor headers without a session',async()=>{const response=await authRoute('signout',request({},{'x-editor-id':randomUUID(),'x-editor-role':'administrator'}),env);expect(response.status).toBe(401);});
it('signout checks origin and CSRF and revokes server session',async()=>{
 const editor=await client.editorUser.create({data:{email:randomUUID()+'@pelicancove.org',authSubject:randomUUID(),role:'editor',displayName:'Editor',enabled:true,status:'active'}});
 const session=await auth.createSession(editor.id,undefined,'request');const cookie='__Host-admin-session='+session.token;
 expect((await authRoute('signout',request({csrfToken:session.csrf},{cookie,origin:'https://evil.example'}),env)).status).toBe(403);
 expect((await authRoute('signout',request({csrfToken:'wrong'},{cookie}),env)).status).toBe(403);
 expect((await authRoute('signout',request({csrfToken:session.csrf},{cookie}),env)).status).toBe(200);
 expect(await auth.session(session.token)).toBeNull();
});
it('signin requires same-origin CSRF before issuing browser-bound login',async()=>{
 const csrf='x'.repeat(43);const cookie='__Host-admin-csrf='+csrf;
 expect((await authRoute('signin',request({csrfToken:csrf},{cookie,origin:'https://evil.example'}),env)).status).toBe(403);
 expect((await authRoute('signin',request({csrfToken:'wrong'},{cookie}),env)).status).toBe(403);
});
it('callback browser mismatch and replay fail; canonical origin prevents open redirect',async()=>{
 const editor=await client.editorUser.create({data:{email:randomUUID()+'@pelicancove.org',role:'editor',displayName:'Editor',enabled:true}});
 const login=await auth.createLogin('/admin');
 const url='https://evil.example/api/admin/auth/callback?code=code&state='+login.state;
 const callback=vi.fn(async(url:URL)=>{ expect(url.origin).toBe(origin);return {email:editor.email,subject:randomUUID()}; });
 const oidc={callback} as never;
 expect((await authRoute('callback',new Request(url,{headers:{cookie:'__Host-admin-login=wrong'}}),env,{oidc})).status).toBe(401);expect(callback).not.toHaveBeenCalled();
 const response=await authRoute('callback',new Request(url,{headers:{cookie:'__Host-admin-login='+login.browser,host:'evil.example','x-forwarded-host':'evil.example'}}),env,{oidc});
 expect(response.status).toBe(303);expect(response.headers.get('location')).toBe(origin+'/admin');
 expect(String(callback.mock.calls[0]?.[0])).toContain(origin);
 expect(response.headers.get('set-cookie')).toContain('HttpOnly; Secure; SameSite=Lax');
 expect((await authRoute('callback',new Request(url,{headers:{cookie:'__Host-admin-login='+login.browser}}),env,{oidc})).status).toBe(401);
});
it('requireEditor loads enabled status and role each request',async()=>{
 for(const [key,value] of Object.entries(env))vi.stubEnv(key,value);
 const editor=await client.editorUser.create({data:{email:randomUUID()+'@pelicancove.org',authSubject:randomUUID(),role:'editor',displayName:'Editor',enabled:true,status:'active'}});
 const session=await auth.createSession(editor.id,undefined,'request');const req=request({},{cookie:'__Host-admin-session='+session.token});
 expect((await requireEditor(req,'content:read')).editorId).toBe(editor.id);
 await expect(requireEditor(req,'editors:manage')).rejects.toMatchObject({code:'FORBIDDEN'});
 await client.editorUser.update({where:{id:editor.id},data:{role:'administrator'}});expect((await requireEditor(req,'editors:manage')).capabilities).toContain('editors:manage');
 await client.editorUser.update({where:{id:editor.id},data:{enabled:false}});await expect(requireEditor(req,'content:read')).rejects.toMatchObject({code:'UNAUTHENTICATED'});
});
