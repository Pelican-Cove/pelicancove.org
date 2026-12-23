import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
export async function runEditorCommand(args, env = process.env, output = console.log) {
    const [action, input, role = 'editor'] = args;
    if (action === 'purge' && args.length === 1) {
        if (!env.DATABASE_URL)
            throw new Error('DATABASE_URL required');
        const { createClient, AuthRepository } = await import('../packages/db/dist/src/index.js');
        const client = createClient(env.DATABASE_URL);
        try {
            await new AuthRepository(client).purge();
            output('Authentication cleanup batch completed.');
        }
        finally {
            await client.$disconnect();
        }
        return;
    }
    const { normalizeEditorEmail } = await import('../packages/db/dist/src/index.js');
    let email;
    try {
        email = typeof input === 'string' ? normalizeEditorEmail(input) : input;
    }
    catch {
        throw new Error('Usage: admin-editor.mjs invite|disable|enable|reset-identity|revoke-sessions account@pelicancove.org [editor|administrator]');
    }
    if (args.length > 3 || !['invite', 'disable', 'revoke-sessions', 'enable', 'reset-identity'].includes(action) || typeof email !== 'string' || !/^[^\s@]+@pelicancove\.org$/.test(email) || !['editor', 'administrator'].includes(role))
        throw new Error('Usage: admin-editor.mjs invite|disable|revoke-sessions account@pelicancove.org [editor|administrator]');
    if (!env.DATABASE_URL)
        throw new Error('DATABASE_URL required');
    const { createClient, AuthRepository } = await import('../packages/db/dist/src/index.js');
    const client = createClient(env.DATABASE_URL);
    const repository = new AuthRepository(client);
    const requestId = randomUUID();
    try {
        if (action === 'invite')
            await repository.invite(email, role, requestId);
        else if (action === 'disable')
            await repository.disable(email, requestId);
        else if (action === 'enable')
            await repository.enable(email, requestId);
        else if (action === 'reset-identity')
            await repository.resetIdentity(email, requestId);
        else {
            const editor = await client.editorUser.findUnique({ where: { email } });
            if (!editor)
                throw new Error('Editor not found');
            await repository.revoke(editor.id, requestId);
        }
        output('Editor operation completed. Request ID: ' + requestId);
    }
    catch (error) {
        try {
            await client.adminAuditLog.create({ data: { actorType: 'operator', action: 'auth.operator.' + action, outcome: 'denied', redactedReason: 'invalid_request', requestId } });
        }
        catch { /* no credentials or raw database errors */ }
        throw new Error((error instanceof Error && error.message === 'Editor already exists; use enable.' ? 'Editor already exists; use enable.' : 'Editor operation failed.') + ' Request ID: ' + requestId);
    }
    finally {
        await client.$disconnect();
    }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await runEditorCommand(process.argv.slice(2));
    }
    catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
