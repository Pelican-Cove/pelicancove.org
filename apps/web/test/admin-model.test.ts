import { expect, it } from 'vitest';
import { readAdminBudget } from '../src/server/providers/admin-model';
const valid = { ANTHROPIC_API_KEY: 'fake-test-key', ANTHROPIC_MODEL: 'claude-sonnet-4-5-20250929', ADMIN_AI_DAILY_BUDGET_MICRO_USD: '100', ADMIN_AI_MONTHLY_BUDGET_MICRO_USD: '1000' };
it.each(['', '0', '-1', '1.2', '1e3', ' 100', '100 ', 'canary-private'])('rejects malformed budget without exposing value %s', value => {
 expect(() => readAdminBudget({ ...valid, ADMIN_AI_DAILY_BUDGET_MICRO_USD: value })).toThrow('Invalid ADMIN_AI_DAILY_BUDGET_MICRO_USD');
 try { readAdminBudget({ ...valid, ADMIN_AI_DAILY_BUDGET_MICRO_USD: value }); } catch (error) { expect(String(error)).not.toContain('canary-private'); }
});
it('fails closed for missing monthly budget', () => expect(() => readAdminBudget({ ...valid, ADMIN_AI_MONTHLY_BUDGET_MICRO_USD: undefined })).toThrow('Invalid ADMIN_AI_MONTHLY_BUDGET_MICRO_USD'));
it('retains spec default but refuses retired model', () => expect(() => readAdminBudget(valid)).toThrow('Invalid ANTHROPIC_MODEL'));
it('rejects unknown model without exposing value', () => expect(() => readAdminBudget({ ...valid, ANTHROPIC_MODEL: 'canary-private' })).toThrow('Invalid ANTHROPIC_MODEL'));
