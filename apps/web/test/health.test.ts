import { expect, it } from 'vitest';
import { GET } from '../src/app/api/health/live/route.js';
it('returns live health without external services', async () => { const response = GET(); expect(response.status).toBe(200); expect(await response.json()).toEqual({ status: 'ok' }); });
