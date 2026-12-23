import test from 'node:test';
import assert from 'node:assert/strict';
import { runEditorCommand } from '../scripts/admin-editor.mjs';
test('operator CLI rejects wrong domain and missing DATABASE_URL without secrets', async () => {
    for (const args of [['invite', 'someone@example.org'], ['disable', 'someone@example.org'], ['revoke-sessions', 'someone@example.org'], ['invite', 'operator@pelicancove.org', 'owner']])
        await assert.rejects(runEditorCommand(args, {}), /Usage:/);
    await assert.rejects(runEditorCommand(['invite', 'operator@pelicancove.org'], {}), /DATABASE_URL required/);
});
