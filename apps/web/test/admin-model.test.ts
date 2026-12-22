// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { createAdminModel, readAdminBudget } from '../src/server/providers/admin-model';
it('factory exposes bounded run only', async () => {
 const factory = await createAdminModel({ ANTHROPIC_API_KEY: 'fake-test-key', ANTHROPIC_MODEL: 'claude-sonnet-5-6', ADMIN_AI_DAILY_BUDGET_MICRO_USD: '10000000', ADMIN_AI_MONTHLY_BUDGET_MICRO_USD: '10000000' });
 expect(typeof factory).toBe('function'); expect(factory).not.toHaveProperty('model');
});
it('factory budgets injected Sonnet transport before sending and records receipt', async () => {
 const order: string[] = [];
 const reserve = vi.fn(async () => { order.push('reserve'); });
 const record = vi.fn(async () => { order.push('record'); });
 const Constructor = vi.fn(function () { return { reserve, record, release: vi.fn() }; });
 vi.doMock('@pelicancove/db', () => ({ UsageRepository: Constructor }));
 try {
  const transport = vi.fn(async () => {
   order.push('send');
   return new Response(JSON.stringify({ id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-sonnet-5-6', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Draft only' }], usage: { input_tokens: 10, output_tokens: 3, cache_creation_input_tokens: null, cache_read_input_tokens: null } }), { headers: { 'content-type': 'application/json', 'request-id': 'req_factory' } });
  });
  const run = await createAdminModel({ ANTHROPIC_API_KEY: 'fake-test-key', ANTHROPIC_MODEL: 'claude-sonnet-5-6', ADMIN_AI_DAILY_BUDGET_MICRO_USD: '10000000', ADMIN_AI_MONTHLY_BUDGET_MICRO_USD: '10000000' }, transport);
  const client = {} as never;
  const result = await run({ conversationId: 'conversation', actor: { editorId: 'editor', requestId: 'factory', capabilities: [] }, messages: [{ role: 'user', content: 'Hello' }] }, {} as never, client);
  expect(result).toEqual({ text: 'Draft only', drafts: [] });
  expect(order).toEqual(['reserve', 'send', 'record']); expect(transport).toHaveBeenCalledOnce(); expect(Constructor).toHaveBeenCalledWith(client);
 } finally { vi.doUnmock('@pelicancove/db'); }
});
const valid = { ANTHROPIC_API_KEY: 'fake-test-key', ANTHROPIC_MODEL: 'claude-sonnet-4-5-20250929', ADMIN_AI_DAILY_BUDGET_MICRO_USD: '100', ADMIN_AI_MONTHLY_BUDGET_MICRO_USD: '1000' };
it.each(['', '0', '-1', '1.2', '1e3', ' 100', '100 ', 'canary-private'])('rejects malformed budget without exposing value %s', value => {
 expect(() => readAdminBudget({ ...valid, ADMIN_AI_DAILY_BUDGET_MICRO_USD: value })).toThrow('Invalid ADMIN_AI_DAILY_BUDGET_MICRO_USD');
 try { readAdminBudget({ ...valid, ADMIN_AI_DAILY_BUDGET_MICRO_USD: value }); } catch (error) { expect(String(error)).not.toContain('canary-private'); }
});
it('fails closed for missing monthly budget', () => expect(() => readAdminBudget({ ...valid, ADMIN_AI_MONTHLY_BUDGET_MICRO_USD: undefined })).toThrow('Invalid ADMIN_AI_MONTHLY_BUDGET_MICRO_USD'));
it('refuses retired model even after default replacement', () => expect(() => readAdminBudget(valid)).toThrow('Invalid ANTHROPIC_MODEL'));
it('uses Sonnet 5.6 when model omitted and budgets explicitly configured', () => {
 expect(readAdminBudget({ ...valid, ANTHROPIC_MODEL: undefined }).model).toBe('claude-sonnet-5-6');
});
it('rejects unknown model without exposing value', () => expect(() => readAdminBudget({ ...valid, ANTHROPIC_MODEL: 'canary-private' })).toThrow('Invalid ANTHROPIC_MODEL'));
