import { expect, it, vi } from 'vitest';
import { ModelError } from '../src/provider/port.js';
import type { ModelReply } from '../src/provider/port.js';
import { DEFAULT_MODEL } from '../src/provider/pricing.js';
import { runAdminTurn } from '../src/orchestrator/run.js';
import { FakeModel } from '../src/provider/fake.js';
const turn = { messages: [{ role: 'user' as const, content: 'Improve heading' }], actor: { editorId: 'editor', requestId: 'turn-1', capabilities: ['content:read'] }, conversationId: 'conversation' };
it('stops at budget limit without contacting provider', async () => {
 const model = new FakeModel([]);
 const usage = { reserve: vi.fn().mockRejectedValue(Object.assign(new Error('RATE_LIMITED'), { code: 'RATE_LIMITED' })), record: vi.fn(), release: vi.fn() };
 await expect(runAdminTurn(turn, { model, tools: {} as never, usage, budget: { model: 'claude-sonnet-4-5-20250929', dailyMicroUsd: 1n, monthlyMicroUsd: 1n } })).rejects.toMatchObject({ code: 'RATE_LIMITED' });
 expect(model.calls).toHaveLength(0);
});
function setup(replies: ModelReply[] = []) {
 const model = new FakeModel(replies);
 return { model, tools: {} as never, usage: { reserve: vi.fn(), record: vi.fn(), release: vi.fn() }, budget: { model: DEFAULT_MODEL, dailyMicroUsd: 10000000n, monthlyMicroUsd: 10000000n } };
}
function answer(overrides: Partial<ModelReply> = {}): ModelReply { return { stopReason: overrides.toolCalls?.length ? 'tool_use' : 'end_turn', text: 'Draft', toolCalls: [], model: DEFAULT_MODEL, requestId: 'request_1', usage: { inputTokens: 1, outputTokens: 2, cacheWriteTokens: 0, cacheReadTokens: 0 }, ...overrides }; }
it.each(['unknown', '', 'claude-free'])('refuses unknown pricing %s', async model => { const deps = setup(); deps.budget.model = model; await expect(runAdminTurn(turn, deps)).rejects.toMatchObject({ code: 'UNAVAILABLE' }); expect(deps.model.calls).toHaveLength(0); });
it('refuses missing budget', async () => { const deps = setup(); await expect(runAdminTurn(turn, { ...deps, budget: undefined as never })).rejects.toMatchObject({ code: 'UNAVAILABLE' }); });
it.each([{ model: 'wrong' }, { usage: undefined }, { usage: { inputTokens: -1, outputTokens: 2, cacheWriteTokens: 0, cacheReadTokens: 0 } }])('keeps reservation for malformed reply %j', async bad => { const deps = setup([answer(bad as never)]); await expect(runAdminTurn(turn, deps)).rejects.toMatchObject({ code: 'UNAVAILABLE' }); expect(deps.usage.release).not.toHaveBeenCalled(); expect(deps.usage.record).not.toHaveBeenCalled(); });
it('rejects oversized context before provider', async () => { const deps = setup(); await expect(runAdminTurn({ ...turn, messages: [{ role: 'user', content: 'x'.repeat(300000) }] }, deps)).rejects.toMatchObject({ code: 'INVALID' }); expect(deps.model.calls).toHaveLength(0); });
it('honours already aborted signal', async () => { const deps = setup(); await expect(runAdminTurn({ ...turn, signal: AbortSignal.abort() }, deps)).rejects.toMatchObject({ code: 'ABORTED' }); expect(deps.model.calls).toHaveLength(0); });
it.each(['UNAVAILABLE', 'RATE_LIMITED'] as const)('does not hide outage or retry %s', async code => { const deps = setup(); const complete = vi.fn().mockRejectedValue(new ModelError(code, code === 'RATE_LIMITED')); await expect(runAdminTurn(turn, { ...deps, model: { complete } })).rejects.toMatchObject({ code }); expect(complete).toHaveBeenCalledTimes(1); expect(deps.usage.reserve).toHaveBeenCalledTimes(1); expect(deps.usage.release).toHaveBeenCalledTimes(code === 'RATE_LIMITED' ? 1 : 0); });
it('reserves and records safe retry attempts separately, honours retry-after', async () => {
 vi.useFakeTimers(); try {
  const deps = setup(); const complete = vi.fn().mockRejectedValueOnce(new ModelError('RATE_LIMITED', true, 1000)).mockResolvedValueOnce(answer());
  const pending = runAdminTurn(turn, { ...deps, model: { complete } });
  await vi.advanceTimersByTimeAsync(999); expect(complete).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1); await pending;
  expect(complete).toHaveBeenCalledTimes(2); expect(deps.usage.reserve).toHaveBeenCalledTimes(2); expect(deps.usage.release).toHaveBeenCalledTimes(1); expect(deps.usage.record).toHaveBeenCalledTimes(1);
  expect(deps.usage.reserve.mock.calls[0]![0].key).not.toBe(deps.usage.reserve.mock.calls[1]![0].key);
 } finally { vi.useRealTimers(); }
});
it('times out unknown outcome without releasing charge', async () => { vi.useFakeTimers(); try { const deps = setup(); const pending = runAdminTurn(turn, { ...deps, model: { complete: () => new Promise(() => {}) } }); const assertion = expect(pending).rejects.toMatchObject({ code: 'TIMEOUT' }); await vi.advanceTimersByTimeAsync(180001); await assertion; expect(deps.usage.release).not.toHaveBeenCalled(); } finally { vi.useRealTimers(); } });
it('rejects invalid tool JSON after accounting', async () => { const deps = setup([answer({ toolCalls: [{ id: 'call1', name: 'readContent', input: '{' }] })]); await expect(runAdminTurn(turn, deps)).rejects.toMatchObject({ code: 'INVALID' }); expect(deps.usage.record).toHaveBeenCalledTimes(1); });
it('caps tool rounds', async () => { const deps = setup(Array.from({ length: 8 }, (_, i) => answer({ requestId: `request_${i}`, toolCalls: [{ id: `call_${i}`, name: 'unknown', input: {} }] }))); await expect(runAdminTurn(turn, deps)).rejects.toMatchObject({ code: 'RATE_LIMITED' }); expect(deps.model.calls).toHaveLength(8); expect(deps.usage.record).toHaveBeenCalledTimes(8); });
it('caps tools per round', async () => { const deps = setup([answer({ toolCalls: Array.from({ length: 9 }, (_, i) => ({ id: `call_${i}`, name: 'unknown', input: {} })) })]); await expect(runAdminTurn(turn, deps)).rejects.toMatchObject({ code: 'INVALID' }); });
it('redacts canary secrets and personal conversation details', async () => { const canary = 'canary-private'; const deps = setup([answer({ text: `api_key=${canary} person@example.org 415-555-0199` })]); const result = await runAdminTurn({ ...turn, messages: [{ role: 'user', content: `api_key=${canary} person@example.org 415-555-0199` }] }, deps); expect(JSON.stringify(result)).not.toContain(canary); expect(JSON.stringify(deps.model.calls)).not.toContain(canary); expect(JSON.stringify(deps.model.calls)).not.toContain('person@example.org'); expect(JSON.stringify(result)).toContain('person@example.org'); expect(JSON.stringify(deps.usage.record.mock.calls, (_, value: unknown) => typeof value === 'bigint' ? String(value) : value)).not.toContain(canary); });
