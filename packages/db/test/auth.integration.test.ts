import { afterAll, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createClient } from '../src/client.js';
import { AuthRepository, hashToken } from '../src/auth/repository.js';
const client = createClient(process.env.DATABASE_URL!);
const other = createClient(process.env.DATABASE_URL!);
const auth = new AuthRepository(client);
afterAll(async () => { await client.$disconnect(); await other.$disconnect(); });
async function invite() { return client.editorUser.create({ data: { email: `${randomUUID()}@pelicancove.org`, displayName: 'Invited editor', role: 'editor', enabled: true } }); }
it('operator CLI invites first administrator, revokes sessions and disables with audit', async () => {
 const email=randomUUID()+'@pelicancove.org';
 const command=(args:string[])=>execFileSync(process.execPath,[fileURLToPath(new URL('../../../scripts/admin-editor.mjs',import.meta.url)),...args],{encoding:'utf8',env:{...process.env}});
 expect(command(['invite',email,'administrator'])).toMatch(/Editor operation completed/);
 const editor=await client.editorUser.findUniqueOrThrow({where:{email}});
 await auth.acceptIdentity({email,subject:randomUUID()},'operator-test');
 const first=await auth.createSession(editor.id,undefined,'operator-test');
 const output=command(['revoke-sessions',email]);expect(output).not.toContain(first.token);expect(output).not.toContain(email);expect(await auth.session(first.token)).toBeNull();
 const second=await auth.createSession(editor.id,undefined,'operator-test');command(['disable',email]);expect(await auth.session(second.token)).toBeNull();
 expect(await client.adminAuditLog.count({where:{actorId:editor.id}})).toBeGreaterThanOrEqual(6);
});
it('requires enabled invitation and never rebinds an email', async () => {
 const editor = await invite();
 await expect(auth.acceptIdentity({ email: 'missing@pelicancove.org', subject: randomUUID() }, 'request')).rejects.toMatchObject({ code: 'FORBIDDEN' });
 await auth.acceptIdentity({ email: editor.email, subject: 'subject-'+editor.id }, 'request');
 await expect(auth.acceptIdentity({ email: editor.email, subject: 'different' }, 'request')).rejects.toMatchObject({ code: 'FORBIDDEN' });
 await client.editorUser.update({ where: { id: editor.id }, data: { enabled: false } });
 await expect(auth.acceptIdentity({ email: editor.email, subject: 'subject-'+editor.id }, 'request')).rejects.toMatchObject({ code: 'FORBIDDEN' });
});
it('two simultaneous first sign-ins bind exactly one subject', async () => {
 const editor = await invite();
 const result = await Promise.allSettled([auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'a'), new AuthRepository(other).acceptIdentity({ email: editor.email, subject: randomUUID() }, 'b')]);
 expect(result.filter(x => x.status === 'fulfilled')).toHaveLength(1);
 expect(result.filter(x => x.status === 'rejected')).toHaveLength(1);
});
it('stores hashes only, rotates session, enforces DB idle and absolute expiry and revocation', async () => {
 const editor = await invite(); await auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'request');
 const first = await auth.createSession(editor.id, undefined, 'request');
 expect(await auth.session(first.token)).toMatchObject({ editorId: editor.id });
 expect(await client.adminSession.findUnique({ where: { tokenHash: hashToken(first.token) } })).not.toHaveProperty('token');
 const second = await auth.createSession(editor.id, first.token, 'request');
 expect(await auth.session(first.token)).toBeNull();
 await client.adminSession.update({ where: { tokenHash: hashToken(second.token) }, data: { idleExpiresAt: new Date(0) } });
 expect(await auth.session(second.token)).toBeNull();
 const third = await auth.createSession(editor.id, undefined, 'request');
 await client.adminSession.update({ where: { tokenHash: hashToken(third.token) }, data: { expiresAt: new Date(0) } });
 expect(await auth.session(third.token)).toBeNull();
 const fourth = await auth.createSession(editor.id, undefined, 'request');
 await auth.revoke(editor.id, 'request'); expect(await auth.session(fourth.token)).toBeNull();
});
it('reloads editor access and disabling ends all sessions', async () => {
 const editor = await invite(); await auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'request');
 const session = await auth.createSession(editor.id, undefined, 'request');
 await auth.disable(editor.email, 'request');
 expect(await auth.session(session.token)).toBeNull();
 expect(await client.adminSession.count({ where: { editorId: editor.id, revokedAt: null } })).toBe(0);
});
it('login transaction bound to browser, short lived and single use', async () => {
 const login = await auth.createLogin('/admin');
 await expect(auth.consumeLogin(login.state, 'wrong-browser')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
 expect(await auth.consumeLogin(login.state, login.browser)).toMatchObject({ nonce: login.nonce, verifier: login.verifier });
 await expect(auth.consumeLogin(login.state, login.browser)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
 const expired = await auth.createLogin('/admin');
 await client.adminLogin.update({ where: { stateHash: hashToken(expired.state) }, data: { expiresAt: new Date(0) } });
 await expect(auth.consumeLogin(expired.state, expired.browser)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
});
it('rate limits shared between two clients and purges old rows', async () => {
 const key = hashToken(randomUUID());
 const results = await Promise.allSettled([auth.rateLimit(key, 1, 60), new AuthRepository(other).rateLimit(key, 1, 60)]);
 expect(results.filter(x => x.status === 'fulfilled')).toHaveLength(1);
 expect(results.filter(x => x.status === 'rejected')).toHaveLength(1);
 await client.adminRateLimit.updateMany({ where: { key }, data: { expiresAt: new Date(0) } });
 await auth.rateLimit(hashToken(randomUUID()), 1, 60);
 expect(await client.adminRateLimit.count({ where: { key } })).toBe(0);
});
