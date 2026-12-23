import { createHash, randomBytes } from 'node:crypto';
import type { PrismaClient } from '../../generated/prisma/client.js';
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');
export class AuthError extends Error { constructor(public readonly code: 'FORBIDDEN' | 'UNAUTHENTICATED' | 'RATE_LIMITED') { super(code); } }
export function capabilities(role: string): string[] { return role === 'administrator' ? ['content:read','content:preview','content:propose','content:publish','editors:manage','audit:read','usage:read'] : role === 'editor' ? ['content:read','content:preview','content:propose','content:publish'] : []; }
export class AuthRepository {
 constructor(private readonly client: PrismaClient) {}
 async audit(action: string, outcome: string, requestId: string, actorId?: string) { await this.client.adminAuditLog.create({ data: { action, outcome, requestId, actorId, actorType: actorId ? 'human' : 'system' } }); }
 async acceptIdentity(identity: { email: string; subject: string }, requestId: string) {
  return this.client.$transaction(async tx => {
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${identity.subject}, 0))::text`;
   const bound = await tx.editorUser.findUnique({ where: { authSubject: identity.subject } });
   await tx.$queryRaw`SELECT id FROM editor_users WHERE email = ${identity.email} OR auth_subject = ${identity.subject} ORDER BY id FOR UPDATE`;
   const editor = bound ? await tx.editorUser.findUnique({ where: { id: bound.id } }) : await tx.editorUser.findUnique({ where: { email: identity.email } });
   if (!editor?.enabled || editor.status === 'disabled' || !['editor','administrator'].includes(editor.role) || (editor.authSubject && editor.authSubject !== identity.subject)) throw new AuthError('FORBIDDEN');
   const result = await tx.editorUser.update({ where: { id: editor.id }, data: { authSubject: identity.subject, status: 'active' } });
   await tx.adminAuditLog.create({ data: { actorId: editor.id, actorType: 'human', action: 'auth.signin', outcome: 'success', requestId } });
   return result;
  });
 }
 async createSession(editorId: string, oldToken: string | undefined, requestId: string) {
  const token = randomToken(), csrf = randomToken();
  await this.client.$transaction(async tx => {
   await tx.$queryRaw`SELECT id FROM editor_users WHERE id=${editorId}::uuid FOR UPDATE`;
   const editor = await tx.editorUser.findUnique({ where: { id: editorId } });
   if (!editor?.enabled || editor.status !== 'active') throw new AuthError('FORBIDDEN');
   if (oldToken) await tx.$executeRaw`UPDATE admin_sessions SET revoked_at=now() WHERE token_hash=${hashToken(oldToken)}`;
   await tx.$executeRaw`INSERT INTO admin_sessions(token_hash,editor_id,csrf_hash,idle_expires_at,expires_at) VALUES (${hashToken(token)},${editorId}::uuid,${hashToken(csrf)},now()+interval '30 minutes',now()+interval '12 hours')`;
   await tx.adminAuditLog.create({ data: { actorId: editorId, actorType: 'human', action: 'auth.session.create', outcome: 'success', requestId } });
  });
  return { token, csrf };
 }
 async session(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const rows = await this.client.$queryRaw<Array<{ editorId: string; csrfHash: string; role: string }>>`UPDATE admin_sessions s SET idle_expires_at=LEAST(s.expires_at,now()+interval '30 minutes') FROM editor_users e WHERE s.token_hash=${hashToken(token)} AND s.editor_id=e.id AND s.revoked_at IS NULL AND s.idle_expires_at>now() AND s.expires_at>now() AND e.enabled AND e.status='active' AND e.auth_subject IS NOT NULL RETURNING s.editor_id AS "editorId",s.csrf_hash AS "csrfHash",e.role`;
  const row = rows[0]; return row ? { ...row, capabilities: capabilities(row.role) } : null;
 }
 async revoke(editorId: string, requestId: string) { await this.client.$transaction(async tx => { await tx.$executeRaw`UPDATE admin_sessions SET revoked_at=now() WHERE editor_id=${editorId}::uuid AND revoked_at IS NULL`; await tx.adminAuditLog.create({ data: { actorId: editorId, actorType: 'system', action: 'auth.sessions.revoke', outcome: 'success', requestId } }); }); }
 async signOut(token: string, requestId: string) { await this.client.$transaction(async tx => { const session = await tx.adminSession.findUnique({ where: { tokenHash: hashToken(token) } }); await tx.$executeRaw`UPDATE admin_sessions SET revoked_at=now() WHERE token_hash=${hashToken(token)}`; await tx.adminAuditLog.create({ data: { actorId: session?.editorId, actorType: 'human', action: 'auth.signout', outcome: 'success', requestId } }); }); }
 async disable(email: string, requestId: string) { await this.client.$transaction(async tx => { const editor = await tx.editorUser.update({ where: { email }, data: { enabled: false, status: 'disabled' } }); await tx.$executeRaw`UPDATE admin_sessions SET revoked_at=now() WHERE editor_id=${editor.id}::uuid`; await tx.adminAuditLog.create({ data: { actorId: editor.id, actorType: 'system', action: 'auth.editor.disable', outcome: 'success', requestId } }); }); }
 async invite(email: string, role: string, requestId: string) {
  if (!/^[^\s@]+@pelicancove\.org$/.test(email) || !['editor','administrator'].includes(role)) throw new AuthError('FORBIDDEN');
  await this.client.$transaction(async tx => { const editor = await tx.editorUser.create({ data: { email, role, displayName: 'Invited editor', enabled: true, invitedAt: new Date() } }); await tx.adminAuditLog.create({ data: { actorId: editor.id, actorType: 'system', action: 'auth.editor.invite', outcome: 'success', requestId } }); });
 }
 async createLogin(returnPath: string) {
  const state=randomToken(), browser=randomToken(), nonce=randomToken(), verifier=randomToken();
  await this.client.$executeRaw`DELETE FROM admin_logins WHERE expires_at<now()`;
  await this.client.$executeRaw`INSERT INTO admin_logins(state_hash,browser_hash,nonce,verifier,return_path,expires_at) VALUES (${hashToken(state)},${hashToken(browser)},${nonce},${verifier},${returnPath},now()+interval '5 minutes')`;
  return { state, browser, nonce, verifier };
 }
 async consumeLogin(state: string, browser: string) {
  const rows = await this.client.$queryRaw<Array<{ nonce:string; verifier:string; returnPath:string }>>`UPDATE admin_logins SET consumed_at=now() WHERE state_hash=${hashToken(state)} AND browser_hash=${hashToken(browser)} AND consumed_at IS NULL AND expires_at>now() RETURNING nonce,verifier,return_path AS "returnPath"`;
  if (!rows[0]) throw new AuthError('UNAUTHENTICATED'); return rows[0];
 }
 async rateLimit(key: string, limit: number, seconds: number) {
  const allowed = await this.client.$transaction(async tx => {
   await tx.$executeRaw`DELETE FROM admin_rate_limits WHERE expires_at<now()`;
   const rows=await tx.$queryRaw<Array<{ count:number }>>`INSERT INTO admin_rate_limits(key,count,expires_at) VALUES (${key},1,now()+${seconds}*interval '1 second') ON CONFLICT (key) DO UPDATE SET count=admin_rate_limits.count+1 RETURNING count`;
   return rows[0]!.count<=limit;
  });
  if (!allowed) throw new AuthError('RATE_LIMITED');
 }
}
