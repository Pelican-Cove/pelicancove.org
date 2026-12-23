import '../../scripts/check-auth-build.mjs';
import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';
const config: NextConfig = { skipTrailingSlashRedirect: true, output: 'standalone', outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)), transpilePackages: ['@pelicancove/ui'] };
export default config;
