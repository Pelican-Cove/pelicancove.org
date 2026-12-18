import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['--test', 'tests/workspace.test.mjs', 'tests/dependencies.test.mjs'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
