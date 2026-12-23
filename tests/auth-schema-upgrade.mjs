import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const name = 'pelicancove_test_' + randomUUID().replaceAll('-', '');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const sql = text => execFileSync('docker', ['exec', '-i', name, 'psql', '-U', 'postgres', '-d', name, '-v', 'ON_ERROR_STOP=1', '-At'], { input: text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
try {
    docker('run', '--detach', '--name', name, '--env', 'POSTGRES_PASSWORD=postgres', '--env', `POSTGRES_DB=${name}`, 'postgres:17-alpine');
    let ready = false;
    for (let i = 0; i < 60; i++) {
        try {
            sql('SELECT 1');
            ready = true;
            break;
        }
        catch {
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }
    assert.ok(ready);
    for (const migration of ['202612180001_content', '202612180002_version_lifecycle', '202612220001_ai_budgets'])
        sql(readFileSync(`packages/db/prisma/migrations/${migration}/migration.sql`, 'utf8'));
    const editor = randomUUID(), entity = randomUUID(), draft = randomUUID(), confirmation = randomUUID();
    sql(`INSERT INTO editor_users(id,email,display_name,role) VALUES ('${editor}','upgrade@pelicancove.org','Upgrade','editor'); INSERT INTO content_entities(id,kind) VALUES ('${entity}','page'); INSERT INTO content_versions(id,entity_id,locale,base_revision,payload_json,proposed_by_editor_id,rationale) VALUES ('${draft}','${entity}','en',0,'{}','${editor}','upgrade'); INSERT INTO admin_confirmations(id,token_hash,editor_id,session_binding_hash,draft_id,preview_digest,base_revision,expires_at) VALUES ('${confirmation}','legacy','${editor}','legacy','${draft}','legacy',0,now()+interval '1 hour');`);
    sql(readFileSync('packages/db/prisma/migrations/202612220002_admin_auth/migration.sql', 'utf8'));
    assert.equal(sql(`SELECT count(*) FROM editor_users WHERE id='${editor}' AND status='invited' AND NOT enabled`), '1');
    assert.equal(sql(`SELECT count(*) FROM admin_confirmations WHERE id='${confirmation}' AND token_hash='legacy' AND created_at IS NOT NULL`), '1');
    assert.equal(sql(`SELECT count(*) FROM content_versions WHERE id='${draft}'`), '1');
    assert.equal(sql("SELECT count(*) FROM information_schema.tables WHERE table_name IN ('admin_sessions','admin_logins','admin_rate_limits')"), '3');
    console.log('Current-main upgrade with existing editor/draft/confirmation: 4 assertions passed');
}
finally {
    docker('rm', '--force', name);
}
