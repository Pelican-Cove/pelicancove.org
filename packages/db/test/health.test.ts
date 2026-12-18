import { expect, it } from 'vitest';
import { packageHealth } from '../src/index.js';
it('reports package health without database access', () => expect(packageHealth()).toBe('ok'));
