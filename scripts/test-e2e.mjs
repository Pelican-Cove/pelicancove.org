import { spawnSync } from 'node:child_process';
const result = spawnSync('pnpm', ['--filter', '@pelicancove/e2e', 'test:e2e'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
