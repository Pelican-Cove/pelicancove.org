import { createHash, randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export function normalizeEditorEmail(value: string): string {
    const email = value.trim().toLowerCase();
    if (!/^[^\s@]+@pelicancove\.org$/.test(email))
        throw new AuthError('FORBIDDEN');
    return email;
}
export const randomToken = () => randomBytes(32).toString('base64url');
export class AuthError extends Error {
    constructor(public readonly code: 'FORBIDDEN' | 'UNAUTHENTICATED' | 'RATE_LIMITED', public readonly reason: string = code.toLowerCase()) { super(code); }
}
export function capabilities(role: string): string[] { return role === 'administrator' ? ['content:read', 'content:preview', 'content:propose', 'content:publish', 'editors:manage', 'audit:read', 'usage:read'] : role === 'editor' ? ['content:read', 'content:preview', 'content:propose', 'content:publish'] : []; }
export class AuthRepository {
    constructor(private readonly client: PrismaClient) { }
    async audit(action: string, outcome: string, requestId: string, actorId?: string) { if (!actorId && action === 'auth.signin.start')
        return; await this.client.adminAuditLog.create({ data: { action, outcome, requestId, actorId, actorType: actorId ? 'human' : 'system' } }); }
    async denial(action: string, reason: string, requestId: string, actorId?: string, bucket?: string) {
        const reasons = ['uninvited', 'disabled', 'subject_mismatch', 'invalid_claims', 'expired_login', 'csrf', 'origin', 'rate_limited', 'provider_unavailable', 'provider_configuration', 'invalid_request', 'unauthenticated', 'forbidden'];
        const redactedReason = reasons.includes(reason) ? reason : 'invalid_request';
        if (!actorId && !bucket)
            return;
        await this.client.$transaction(async (tx) => {
            // Fixed global ceiling bounds anonymous persistence even across many source addresses.
            if (!actorId) {
                const global = await tx.$queryRaw<Array<{
                    count: number;
                }>> `INSERT INTO admin_rate_limits(key,count,expires_at) VALUES (${hashToken('anonymous-audit-global')},1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN admin_rate_limits.expires_at<=now() THEN 1 ELSE LEAST(admin_rate_limits.count,2147483646)+1 END, expires_at=CASE WHEN admin_rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE admin_rate_limits.expires_at END RETURNING count`;
                if (global[0]!.count > 100)
                    return;
            }
            const key = hashToken('audit:' + (bucket ?? actorId) + ':' + (redactedReason === 'rate_limited' ? 'rate_limited' : 'denied'));
            const rows = await tx.$queryRaw<Array<{
                count: number;
            }>> `INSERT INTO admin_rate_limits(key,count,expires_at) VALUES (${key},1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN admin_rate_limits.expires_at<=now() THEN 1 ELSE 2 END, expires_at=CASE WHEN admin_rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE admin_rate_limits.expires_at END RETURNING count`;
            if (rows[0]!.count !== 1)
                return;
            await tx.adminAuditLog.create({ data: { actorId, actorType: actorId ? 'human' : 'system', action, outcome: 'denied', requestId, redactedReason } });
        });
    }
    async acceptIdentity(identity: {
        email: string;
        subject: string;
    }, requestId: string) {
        return this.client.$transaction(tx => this.acceptIdentityIn(tx, identity, requestId));
    }
    private async acceptIdentityIn(tx: Prisma.TransactionClient, identity: {email: string; subject: string}, requestId: string) {
            await tx.$queryRaw `SELECT pg_advisory_xact_lock(hashtextextended(${identity.subject}, 0))::text`;
            const bound = await tx.editorUser.findUnique({ where: { authSubject: identity.subject } });
            await tx.$queryRaw `SELECT id FROM editor_users WHERE email = ${identity.email} OR auth_subject = ${identity.subject} ORDER BY id FOR UPDATE`;
            const editor = bound ? await tx.editorUser.findUnique({ where: { id: bound.id } }) : await tx.editorUser.findUnique({ where: { email: identity.email } });
            if (!editor)
                throw new AuthError('FORBIDDEN', 'uninvited');
            if (!editor.enabled || editor.status === 'disabled')
                throw new AuthError('FORBIDDEN', 'disabled');
            if (!['editor', 'administrator'].includes(editor.role))
                throw new AuthError('FORBIDDEN', 'forbidden');
            if (editor.authSubject && editor.authSubject !== identity.subject)
                throw new AuthError('FORBIDDEN', 'subject_mismatch');
            const result = await tx.editorUser.update({ where: { id: editor.id }, data: { authSubject: identity.subject, status: 'active' } });
            await tx.adminAuditLog.create({ data: { actorId: editor.id, actorType: 'human', action: 'auth.signin', outcome: 'success', requestId } });
            return result;
    }
    async signIn(identity: {email: string; subject: string}, oldToken: string | undefined, requestId: string, editorRateKey: (editorId: string) => string) {
        return this.client.$transaction(async tx => {
            const editor = await this.acceptIdentityIn(tx, identity, requestId);
            const rows = await tx.$queryRaw<Array<{count: number}>>`INSERT INTO admin_rate_limits(key,count,expires_at) VALUES (${editorRateKey(editor.id)},1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN admin_rate_limits.expires_at<=now() THEN 1 ELSE LEAST(admin_rate_limits.count,2147483646)+1 END, expires_at=CASE WHEN admin_rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE admin_rate_limits.expires_at END RETURNING count`;
            if (rows[0]!.count > 20) throw new AuthError('RATE_LIMITED');
            return this.createSessionIn(tx, editor.id, oldToken, requestId);
        });
    }
    async createSession(editorId: string, oldToken: string | undefined, requestId: string) {
        return this.client.$transaction(tx => this.createSessionIn(tx, editorId, oldToken, requestId));
    }
    private async createSessionIn(tx: Prisma.TransactionClient, editorId: string, oldToken: string | undefined, requestId: string) {
        const token = randomToken(), csrf = randomToken();
            await tx.$queryRaw `SELECT id FROM editor_users WHERE id=${editorId}::uuid FOR UPDATE`;
            const editor = await tx.editorUser.findUnique({ where: { id: editorId } });
            if (!editor?.enabled || editor.status !== 'active')
                throw new AuthError('FORBIDDEN');
            if (oldToken)
                await tx.$executeRaw `UPDATE admin_sessions SET revoked_at=now() WHERE token_hash=${hashToken(oldToken)}`;
            await tx.$executeRaw `INSERT INTO admin_sessions(token_hash,editor_id,csrf_hash,idle_expires_at,expires_at) VALUES (${hashToken(token)},${editorId}::uuid,${hashToken(csrf)},now()+interval '30 minutes',now()+interval '12 hours')`;
            await tx.adminAuditLog.create({ data: { actorId: editorId, actorType: 'human', action: 'auth.session.create', outcome: 'success', requestId } });
        return { token, csrf };
    }
    async session(token: string) {
        if (!/^[A-Za-z0-9_-]{43}$/.test(token))
            return null;
        const rows = await this.client.$queryRaw<Array<{
            editorId: string;
            csrfHash: string;
            role: string;
        }>> `UPDATE admin_sessions s SET idle_expires_at=LEAST(s.expires_at,now()+interval '30 minutes') FROM editor_users e WHERE s.token_hash=${hashToken(token)} AND s.editor_id=e.id AND s.revoked_at IS NULL AND s.idle_expires_at>now() AND s.expires_at>now() AND e.enabled AND e.status='active' AND e.auth_subject IS NOT NULL RETURNING s.editor_id AS "editorId",s.csrf_hash AS "csrfHash",e.role`;
        const row = rows[0];
        return row ? { ...row, capabilities: capabilities(row.role) } : null;
    }
    async revoke(editorId: string, requestId: string) { await this.client.$transaction(async (tx) => { await tx.$queryRaw`SELECT id FROM editor_users WHERE id=${editorId}::uuid FOR UPDATE`; await tx.$executeRaw `UPDATE admin_sessions SET revoked_at=now() WHERE editor_id=${editorId}::uuid AND revoked_at IS NULL`; await tx.adminAuditLog.create({ data: { targetId: editorId, actorType: 'operator', action: 'auth.sessions.revoke', outcome: 'success', requestId } }); }); }
    async signOut(token: string, requestId: string) { await this.client.$transaction(async (tx) => { const session = await tx.adminSession.findUnique({ where: { tokenHash: hashToken(token) } }); await tx.$executeRaw `UPDATE admin_sessions SET revoked_at=now() WHERE token_hash=${hashToken(token)}`; await tx.adminAuditLog.create({ data: { actorId: session?.editorId, actorType: 'human', action: 'auth.signout', outcome: 'success', requestId } }); }); }
    async disable(email: string, requestId: string) { email = normalizeEditorEmail(email); await this.client.$transaction(async (tx) => { const editor = await tx.editorUser.update({ where: { email }, data: { enabled: false, status: 'disabled' } }); await tx.$executeRaw `UPDATE admin_sessions SET revoked_at=now() WHERE editor_id=${editor.id}::uuid`; await tx.adminAuditLog.create({ data: { targetId: editor.id, actorType: 'operator', action: 'auth.editor.disable', outcome: 'success', requestId } }); }); }
    async invite(email: string, role: string, requestId: string) {
        email = normalizeEditorEmail(email);
        if (!/^[^\s@]+@pelicancove\.org$/.test(email) || !['editor', 'administrator'].includes(role))
            throw new AuthError('FORBIDDEN');
        if (await this.client.editorUser.findUnique({ where: { email } }))
            throw new Error('Editor already exists; use enable.');
        await this.client.$transaction(async (tx) => { const editor = await tx.editorUser.create({ data: { email, role, displayName: 'Invited editor', enabled: true, invitedAt: new Date() } }); await tx.adminAuditLog.create({ data: { targetId: editor.id, actorType: 'operator', action: 'auth.editor.invite', outcome: 'success', requestId } }); });
    }
    async enable(email: string, requestId: string) {
        email = normalizeEditorEmail(email);
        await this.client.$transaction(async (tx) => {
            await tx.$queryRaw `SELECT id FROM editor_users WHERE email=${email} FOR UPDATE`;
            const editor = await tx.editorUser.findUniqueOrThrow({ where: { email } });
            await tx.editorUser.update({ where: { id: editor.id }, data: { enabled: true, status: editor.authSubject ? 'active' : 'invited' } });
            await tx.adminAuditLog.create({ data: { targetId: editor.id, actorType: 'operator', action: 'auth.editor.enable', outcome: 'success', requestId } });
        });
    }
    async resetIdentity(email: string, requestId: string) {
        email = normalizeEditorEmail(email);
        await this.client.$transaction(async (tx) => {
            await tx.$queryRaw `SELECT id FROM editor_users WHERE email=${email} FOR UPDATE`;
            const editor = await tx.editorUser.update({ where: { email }, data: { authSubject: null } });
            await tx.$executeRaw `UPDATE admin_sessions SET revoked_at=now() WHERE editor_id=${editor.id}::uuid AND revoked_at IS NULL`;
            await tx.adminAuditLog.create({ data: { targetId: editor.id, actorType: 'operator', action: 'auth.editor.reset_identity', outcome: 'success', requestId } });
        });
    }
    async purge() {
        await this.client.$executeRaw `WITH batch AS (SELECT key FROM admin_rate_limits WHERE expires_at<now()-interval '1 day' ORDER BY key LIMIT 100 FOR UPDATE SKIP LOCKED) DELETE FROM admin_rate_limits r USING batch WHERE r.key=batch.key`;
        await this.client.$executeRaw `WITH batch AS (SELECT state_hash FROM admin_logins WHERE expires_at<now() ORDER BY state_hash LIMIT 100 FOR UPDATE SKIP LOCKED) DELETE FROM admin_logins l USING batch WHERE l.state_hash=batch.state_hash`;
        await this.client.$executeRaw `WITH batch AS (SELECT token_hash FROM admin_sessions s WHERE (revoked_at<now()-interval '7 days' OR LEAST(idle_expires_at,expires_at)<now()-interval '7 days') AND NOT EXISTS (SELECT 1 FROM admin_confirmations c WHERE c.session_binding_hash=s.token_hash) ORDER BY token_hash LIMIT 100 FOR UPDATE SKIP LOCKED) DELETE FROM admin_sessions s USING batch WHERE s.token_hash=batch.token_hash`;
    }
    async createLogin(returnPath: string) {
        const state = randomToken(), browser = randomToken(), nonce = randomToken(), verifier = randomToken();
        await this.client.$executeRaw `INSERT INTO admin_logins(state_hash,browser_hash,nonce,verifier,return_path,expires_at) VALUES (${hashToken(state)},${hashToken(browser)},${nonce},${verifier},${returnPath},now()+interval '5 minutes')`;
        return { state, browser, nonce, verifier };
    }
    async consumeLogin(state: string, browser: string) {
        const rows = await this.client.$queryRaw<Array<{
            nonce: string;
            verifier: string;
            returnPath: string;
        }>> `UPDATE admin_logins SET consumed_at=now() WHERE state_hash=${hashToken(state)} AND browser_hash=${hashToken(browser)} AND consumed_at IS NULL AND expires_at>now() RETURNING nonce,verifier,return_path AS "returnPath"`;
        if (!rows[0])
            throw new AuthError('UNAUTHENTICATED', 'expired_login');
        return rows[0];
    }
    async rateLimit(key: string, limit: number, seconds: number) {
        const allowed = await this.client.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<Array<{
                count: number;
            }>> `INSERT INTO admin_rate_limits(key,count,expires_at) VALUES (${key},1,now()+${seconds}*interval '1 second') ON CONFLICT (key) DO UPDATE SET count=CASE WHEN admin_rate_limits.expires_at<=now() THEN 1 ELSE LEAST(admin_rate_limits.count+1,2147483647) END, expires_at=CASE WHEN admin_rate_limits.expires_at<=now() THEN EXCLUDED.expires_at ELSE admin_rate_limits.expires_at END RETURNING count`;
            return rows[0]!.count <= limit;
        });
        if (!allowed)
            throw new AuthError('RATE_LIMITED');
    }
}
