import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
export function assertTestDatabase(url) {
 const parsed = new URL(url);
 if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !/^pelicancove_test_[a-z0-9_]+$/.test(parsed.pathname.slice(1))) throw new Error('Refusing non-test database');
}
export async function withTestDatabase(run) {
 const name = `pelicancove_test_${randomUUID().replaceAll('-', '')}`;
 const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
 try {
  docker('run', '--detach', '--name', name, '--publish', '127.0.0.1::5432', '--env', 'POSTGRES_PASSWORD=postgres', '--env', `POSTGRES_DB=${name}`, 'postgres:17-alpine');
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
   try { assert.equal(docker('exec', '--env', 'PGPASSWORD=postgres', name, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-d', name, '-Atc', 'SELECT 1'), '1'); ready = true; break; }
   catch { await new Promise(resolve => setTimeout(resolve, 500)); }
  }
  assert.ok(ready, 'isolated Postgres must become ready');
  const port = docker('port', name, '5432/tcp').split(':').at(-1);
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${name}`;
  assertTestDatabase(url);
  const env = { ...process.env, DATABASE_URL: url };
  command(['--filter', '@pelicancove/db', 'exec', 'prisma', 'migrate', 'deploy'], env);
  await run(env);
 } finally { docker('rm', '--force', name); }
}
export function command(args, env) {
 const result = spawnSync('pnpm', args, { stdio: 'inherit', env });
 if (result.status !== 0) throw new Error(`Command failed: pnpm ${args.join(' ')}`);
}
