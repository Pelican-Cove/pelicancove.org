import { cpSync } from 'node:fs';
import { spawn } from 'node:child_process';
cpSync('apps/web/public', 'apps/web/.next/standalone/apps/web/public', { recursive: true });
cpSync('apps/web/.next/static', 'apps/web/.next/standalone/apps/web/.next/static', { recursive: true });
const child = spawn(process.execPath, ['apps/web/.next/standalone/apps/web/server.js'], { stdio: 'inherit', env: { ...process.env, PORT: process.env.PORT ?? '3100', HOSTNAME: '127.0.0.1' } });
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', code => process.exit(code ?? 1));
