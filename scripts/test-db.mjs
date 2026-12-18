import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const name = `pelicancove_test_${randomUUID().replaceAll('-', '')}`;
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
try {
 docker('run', '--detach', '--name', name, '--env', 'POSTGRES_PASSWORD=postgres', '--env', `POSTGRES_DB=${name}`, 'postgres:17-alpine');
 let ready = false;
 for (let attempt = 0; attempt < 60; attempt++) {
  try { assert.equal(docker('exec', '--env', 'PGPASSWORD=postgres', name, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-d', name, '-Atc', 'SELECT 1'), '1'); ready = true; break; }
  catch { await new Promise(resolve => setTimeout(resolve, 500)); }
 }
 assert.ok(ready, 'isolated Postgres must become ready');
 assert.equal(docker('exec', name, 'psql', '-U', 'postgres', '-d', name, '-Atc', 'SELECT 1'), '1');
 console.log('Postgres scaffold integration: 1 passed (SELECT 1; no domain tables until Task 2)');
} finally { docker('rm', '--force', name); }
