import { defineConfig } from 'vitest/config';
export default defineConfig({ oxc: { jsx: { runtime: 'automatic' } }, test: { setupFiles: ['test/network.ts'], environment: 'node', include: ['test/**/*.test.{ts,tsx}'] } });
