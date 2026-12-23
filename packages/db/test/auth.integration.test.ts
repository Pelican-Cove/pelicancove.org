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
    const email = randomUUID() + '@pelicancove.org';
    const command = (args: string[]) => execFileSync(process.execPath, [fileURLToPath(new URL('../../../scripts/admin-editor.mjs', import.meta.url)), ...args], { encoding: 'utf8', env: { ...process.env } });
    expect(command(['invite', email, 'administrator'])).toMatch(/Editor operation completed/);
    const editor = await client.editorUser.findUniqueOrThrow({ where: { email } });
    await auth.acceptIdentity({ email, subject: randomUUID() }, 'operator-test');
    const first = await auth.createSession(editor.id, undefined, 'operator-test');
    const output = command(['revoke-sessions', email]);
    expect(output).not.toContain(first.token);
    expect(output).not.toContain(email);
    expect(await auth.session(first.token)).toBeNull();
    const second = await auth.createSession(editor.id, undefined, 'operator-test');
    command(['disable', ' ' + email.toUpperCase() + ' ']);
    expect(await auth.session(second.token)).toBeNull();
    expect(command(['purge'])).toContain('Authentication cleanup batch completed.');
    expect(command(['enable', email])).toContain('Editor operation completed');
    const restored = await auth.createSession(editor.id, undefined, 'operator-test');
    expect(command(['reset-identity', email])).toContain('Editor operation completed');
    expect(await auth.session(restored.token)).toBeNull();
    expect(() => command(['invite', email])).toThrow(/use enable/);
    expect(await client.adminAuditLog.count({ where: { OR: [{ actorId: editor.id }, { targetId: editor.id }] } })).toBeGreaterThanOrEqual(6);
});
it.each(['reset', 'revoke'])('atomic signin cannot escape ordered operator %s', async (operation) => {
    const editor = await invite();
    const subject = randomUUID();
    let release!: () => void;
    let reached!: () => void;
    const paused = new Promise<void>(resolve => { reached = resolve; });
    const resume = new Promise<void>(resolve => { release = resolve; });
    const gated = client.$extends({ query: { editorUser: { async update({ args, query }) {
        const result = await query(args);
        if (args.data.authSubject === subject) { reached(); await resume; }
        return result;
    } } } });
    const signin = new AuthRepository(gated as unknown as typeof client).signIn({ email: editor.email, subject }, undefined, 'atomic', id => hashToken('atomic:' + id));
    await paused;
    let started!: () => void;
    const queued = new Promise<void>(resolve => { started = resolve; });
    const operatorClient = other.$extends({ query: { $allOperations({ args, query }) {
        started();
        return query(args);
    } } });
    const operator = new AuthRepository(operatorClient as unknown as typeof client);
    const mutation = operation === 'reset' ? operator.resetIdentity(editor.email, 'atomic-reset') : operator.revoke(editor.id, 'atomic-revoke');
    await queued;
    release();
    const session = await signin;
    await mutation;
    if (operation === 'reset') await auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'replacement');
    expect(await auth.session(session.token)).toBeNull();
});
it('atomic signin keeps per-editor rate limit and rolls back denied sessions', async () => {
    const editor = await invite();
    const identity = {email: editor.email, subject: randomUUID()};
    const key = hashToken(randomUUID());
    for (let index = 0; index < 20; index++) await auth.signIn(identity, undefined, 'limited', () => key);
    await expect(auth.signIn(identity, undefined, 'limited', () => key)).rejects.toMatchObject({code: 'RATE_LIMITED'});
    expect(await client.adminSession.count({where: {editorId: editor.id}})).toBe(20);
});
it('DB rejects new non-normalized invited emails', async () => {
    await expect(client.editorUser.create({ data: { email: randomUUID().toUpperCase() + '@PELICANCOVE.ORG', displayName: 'Editor', enabled: true, role: 'editor', invitedAt: new Date() } })).rejects.toThrow();
});
it('normalizes operator email for invite and disable', async () => {
    const local = randomUUID();
    await auth.invite('  ' + local.toUpperCase() + '@PELICANCOVE.ORG  ', 'editor', 'normalize');
    const email = local + '@pelicancove.org';
    const editor = await client.editorUser.findUniqueOrThrow({ where: { email } });
    await auth.acceptIdentity({ email, subject: randomUUID() }, 'normalize');
    await auth.disable('  ' + email.toUpperCase() + '  ', 'normalize');
    expect((await client.editorUser.findUniqueOrThrow({ where: { id: editor.id } })).enabled).toBe(false);
});
it('enable preserves subject without sessions; reset identity revokes sessions', async () => {
    const editor = await invite();
    const subject = randomUUID();
    await auth.acceptIdentity({ email: editor.email, subject }, 'restore');
    await auth.disable(editor.email, 'restore');
    await auth.enable(editor.email, 'restore');
    expect((await client.editorUser.findUniqueOrThrow({ where: { id: editor.id } })).authSubject).toBe(subject);
    expect(await client.adminSession.count({ where: { editorId: editor.id } })).toBe(0);
    const session = await auth.createSession(editor.id, undefined, 'restore');
    await auth.resetIdentity(editor.email, 'restore');
    expect(await auth.session(session.token)).toBeNull();
    expect((await client.editorUser.findUniqueOrThrow({ where: { id: editor.id } })).authSubject).toBeNull();
    await auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'restore');
    await expect(auth.invite(editor.email, 'editor', 'restore')).rejects.toThrow('Editor already exists; use enable.');
});
it('operator audit identifies operator and target separately', async () => {
    const email = randomUUID() + '@pelicancove.org';
    await auth.invite(email, 'editor', 'operator-audit');
    const editor = await client.editorUser.findUniqueOrThrow({ where: { email } });
    await auth.disable(email, 'operator-audit');
    const rows = await client.adminAuditLog.findMany({ where: { requestId: 'operator-audit' } });
    expect(rows).toHaveLength(2);
    for (const row of rows)
        expect(row).toMatchObject({ actorId: null, actorType: 'operator', targetId: editor.id });
});
it('expired bucket resets atomically under concurrent requests without deleting unrelated rows', async () => {
    const key = hashToken(randomUUID());
    await auth.rateLimit(key, 1, 60);
    await client.adminRateLimit.update({ where: { key }, data: { expiresAt: new Date(0) } });
    const unrelated = hashToken(randomUUID());
    await auth.rateLimit(unrelated, 1, 60);
    await client.adminRateLimit.update({ where: { key: unrelated }, data: { expiresAt: new Date(0) } });
    const results = await Promise.allSettled(Array.from({ length: 8 }, (_, index) => (index % 2 ? auth : new AuthRepository(other)).rateLimit(key, 3, 60)));
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(3);
    expect((await client.adminRateLimit.findUniqueOrThrow({ where: { key } })).count).toBe(8);
    expect(await client.adminRateLimit.findUnique({ where: { key: unrelated } })).not.toBeNull();
});
it('housekeeping purges bounded old sessions and rates but retains confirmation binding', async () => {
    const editor = await invite();
    await auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'purge');
    const session = await auth.createSession(editor.id, undefined, 'purge');
    await client.adminSession.update({ where: { tokenHash: hashToken(session.token) }, data: { revokedAt: new Date(0) } });
    const recent = await auth.createSession(editor.id, undefined, 'purge');
    await auth.purge();
    expect(await client.adminSession.findUnique({ where: { tokenHash: hashToken(session.token) } })).toBeNull();
    expect(await client.adminSession.findUnique({ where: { tokenHash: hashToken(recent.token) } })).not.toBeNull();
    const binding = await auth.createSession(editor.id, undefined, 'purge');
    const entity = await client.contentEntity.create({ data: { kind: 'page' } });
    const draft = await client.contentVersion.create({ data: { entityId: entity.id, locale: 'en', baseRevision: 0, payloadJson: {}, proposedByEditorId: editor.id, rationale: 'Confirmation retention fixture' } });
    await client.adminSession.update({ where: { tokenHash: hashToken(binding.token) }, data: { revokedAt: new Date(0) } });
    await client.adminConfirmation.create({ data: { tokenHash: hashToken(randomUUID()), editorId: editor.id, sessionBindingHash: hashToken(binding.token), draftId: draft.id, previewDigest: 'digest', baseRevision: 0, expiresAt: new Date(0) } });
    await auth.purge();
    expect(await client.adminSession.findUnique({ where: { tokenHash: hashToken(binding.token) } })).not.toBeNull();
});
it('denial audits are bounded per anonymous bucket window and contain safe reasons', async () => {
    const bucket = hashToken(randomUUID());
    for (let index = 0; index < 20; index++)
        await auth.denial('auth.signin', 'rate_limited', 'denial', undefined, bucket);
    const rows = await client.adminAuditLog.findMany({ where: { requestId: 'denial' } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorId: null, redactedReason: 'rate_limited' });
});
it('identity denials carry fixed reasons without identity input', async () => {
    await expect(auth.acceptIdentity({ email: randomUUID() + '@pelicancove.org', subject: randomUUID() }, 'reason')).rejects.toMatchObject({ reason: 'uninvited' });
    const editor = await invite();
    await auth.disable(editor.email, 'reason');
    await expect(auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'reason')).rejects.toMatchObject({ reason: 'disabled' });
});
it('anonymous signin starts cannot create unbounded permanent audit rows', async () => {
    const id = randomUUID();
    for (let index = 0; index < 110; index++)
        await auth.audit('auth.signin.start', 'success', id);
    expect(await client.adminAuditLog.count({ where: { requestId: id } })).toBeLessThanOrEqual(1);
});
it('requires enabled invitation and never rebinds an email', async () => {
    const editor = await invite();
    await expect(auth.acceptIdentity({ email: 'missing@pelicancove.org', subject: randomUUID() }, 'request')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await auth.acceptIdentity({ email: editor.email, subject: 'subject-' + editor.id }, 'request');
    await expect(auth.acceptIdentity({ email: editor.email, subject: 'different' }, 'request')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await client.editorUser.update({ where: { id: editor.id }, data: { enabled: false } });
    await expect(auth.acceptIdentity({ email: editor.email, subject: 'subject-' + editor.id }, 'request')).rejects.toMatchObject({ code: 'FORBIDDEN' });
});
it('two simultaneous first sign-ins bind exactly one subject', async () => {
    const editor = await invite();
    const result = await Promise.allSettled([auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'a'), new AuthRepository(other).acceptIdentity({ email: editor.email, subject: randomUUID() }, 'b')]);
    expect(result.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(result.filter(x => x.status === 'rejected')).toHaveLength(1);
});
it('stores hashes only, rotates session, enforces DB idle and absolute expiry and revocation', async () => {
    const editor = await invite();
    await auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'request');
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
    await auth.revoke(editor.id, 'request');
    expect(await auth.session(fourth.token)).toBeNull();
});
it('reloads editor access and disabling ends all sessions', async () => {
    const editor = await invite();
    await auth.acceptIdentity({ email: editor.email, subject: randomUUID() }, 'request');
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
    await auth.rateLimit(key, 1, 60);
    expect((await client.adminRateLimit.findUniqueOrThrow({ where: { key } })).count).toBe(1);
});
