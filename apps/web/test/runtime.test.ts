import { expect, it, vi, afterEach } from 'vitest';
import { assertSafeRuntime } from '../src/server/runtime.js';
afterEach(() => vi.unstubAllEnvs());
it.each(['TEST_AUTH','PROVIDER_MOCK'])('rejects %s in production', key => { vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv(key, '1'); expect(assertSafeRuntime).toThrow('Test modes forbidden in production'); });
it('permits normal production runtime', () => { vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('TEST_AUTH', ''); vi.stubEnv('PROVIDER_MOCK', ''); expect(assertSafeRuntime).not.toThrow(); });
