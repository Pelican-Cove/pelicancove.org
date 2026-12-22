import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const name = `pelicancove_test_${randomUUID().replaceAll('-', '')}`;
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const sql = text => execFileSync('docker', ['exec', '-i', name, 'psql', '-U', 'postgres', '-d', name, '-v', 'ON_ERROR_STOP=1', '-At'], { input: text, encoding: 'utf8' }).trim();
try {
 docker('run', '--detach', '--name', name, '--env', 'POSTGRES_PASSWORD=postgres', '--env', `POSTGRES_DB=${name}`, 'postgres:17-alpine');
 let ready = false;
 for (let i = 0; i < 60; i++) { try { sql('SELECT 1'); ready = true; break; } catch { await new Promise(resolve => setTimeout(resolve, 500)); } }
 assert.ok(ready);
 for (const migration of ['202612180001_content', '202612180002_version_lifecycle']) sql(readFileSync(`packages/db/prisma/migrations/${migration}/migration.sql`, 'utf8'));
 const editor = randomUUID(), conversation = randomUUID();
 sql(`INSERT INTO editor_users(id, email, display_name, role) VALUES ('${editor}', 'upgrade@example.org', 'Upgrade', 'editor');
 INSERT INTO admin_conversations(id, editor_id, updated_at) VALUES ('${conversation}', '${editor}', now());
 INSERT INTO ai_usage(id,conversation_id,request_id,provider,model,input_tokens,output_tokens,cached_tokens,duration_ms,estimated_cost_minor,currency,pricing_version,reported_provider_cost_minor)
 VALUES ('${randomUUID()}','${conversation}','legacy','anthropic','legacy',1,2,3,4,5,'USD','legacy',6);`);
 sql(readFileSync('packages/db/prisma/migrations/202612220001_ai_budgets/migration.sql', 'utf8'));
 assert.equal(sql("SELECT estimated_micro_usd || ',' || reported_provider_micro_usd || ',' || cache_write_tokens || ',' || cache_read_tokens || ',' || estimated_cost_minor FROM ai_usage WHERE request_id='legacy'"), '50000,60000,3,0,5');
 assert.equal(sql("SELECT count(*) FROM ai_usage WHERE created_at IS NOT NULL"), '1');
 // Old binary write after expansion remains readable by new budget accounting.
 sql(`INSERT INTO ai_usage(id,conversation_id,request_id,provider,model,input_tokens,output_tokens,cached_tokens,duration_ms,estimated_cost_minor,currency,pricing_version)
 VALUES ('${randomUUID()}','${conversation}','rollback','anthropic','legacy',1,2,3,4,7,'USD','legacy');`);
 assert.equal(sql("SELECT estimated_micro_usd FROM ai_usage WHERE request_id='rollback'"), '70000');
 console.log('Existing-main rows upgrade and old-binary compatibility: 3 assertions passed');
} finally { docker('rm', '--force', name); }
