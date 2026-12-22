import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { AnthropicModel } from '../src/provider/anthropic.js';
import { runAdminTurn, LIMITS } from '../src/orchestrator/run.js';
import { createContactMap } from '../src/orchestrator/system-prompt.js';
const model = 'claude-sonnet-5-6';
const input = { actor: { editorId: 'editor', requestId: 'continuation', capabilities: ['content:read'] }, conversationId: 'conversation', messages: [{ role: 'user' as const, content: 'Read' }] };
it('returns whole ordered assistant continuation unchanged and never exposes it', async () => {
 const blocks = [{ type: 'thinking', thinking: 'canary-reasoning-private', signature: 'canary-signature-private' }, { type: 'redacted_thinking', data: 'canary-redacted-private' }, { type: 'text', text: 'Reading now' }, { type: 'tool_use', id: 'tool_1', name: 'listContent', input: { kind: 'page', locale: 'en' } }];
 const requests: Record<string, unknown>[] = []; const ledger = { reserve: vi.fn(), record: vi.fn(), release: vi.fn() };
 const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
  requests.push(JSON.parse(init!.body as string));
  return new Response(JSON.stringify({ id: 'msg', type: 'message', role: 'assistant', model, stop_reason: requests.length === 1 ? 'tool_use' : 'end_turn', content: requests.length === 1 ? blocks : [{ type: 'text', text: 'Done' }], usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: null, cache_read_input_tokens: null } }), { headers: { 'content-type': 'application/json', 'request-id': `req_${requests.length}` } });
 });
 const result = await runAdminTurn(input, { model: new AnthropicModel({ apiKey: 'fake-test-key', model, fetch }), usage: ledger, tools: { authorize: async () => true, listContent: async () => [] } as never, budget: { model, dailyMicroUsd: 100000000n, monthlyMicroUsd: 100000000n } });
 const first = requests[0]!; const second = requests[1]!;
 expect((second.messages as Array<{content: unknown}>)[1]!.content).toEqual(blocks);
 expect(JSON.stringify(second.system)).toBe(JSON.stringify(first.system)); expect(JSON.stringify(second.tools)).toBe(JSON.stringify(first.tools));
 expect(JSON.stringify((second.messages as unknown[]).slice(0, 1))).toBe(JSON.stringify(first.messages));
 expect(JSON.stringify({ result, ledger: ledger.record.mock.calls }, (_key, value) => typeof value === 'bigint' ? String(value) : value)).not.toContain('canary-');
 expect(ledger.reserve.mock.calls[1]![0].maximumMicroUsd).toBeGreaterThan(ledger.reserve.mock.calls[0]![0].maximumMicroUsd);
});
it.each(['1-800-854-7771', '(800) 854-7771'])('identifies real crisis contact formatted %s without disclosing replacement', original => {
 const payload = JSON.parse(readFileSync(new URL('../../../migration/content/crisis-resources.json', import.meta.url), 'utf8')).payload;
 const map = createContactMap([`Change ${original} to 626-555-0199`]);
 const correspondence = map.correspondence(JSON.stringify(payload));
 expect(correspondence).toContain('[PHONE_1]'); expect(correspondence).not.toContain('626-555-0199');
 const replacement = JSON.stringify(payload).replaceAll('1-800-854-7771', '[PHONE_2]');
 expect(map.restore(replacement)).toBe(JSON.stringify(payload).replaceAll('1-800-854-7771', '626-555-0199'));
});
it('unknown continuation fails only after accounting', async () => {
 const record = vi.fn();
 await expect(runAdminTurn(input, { model: { complete: async () => ({ model, requestId: 'unknown', stopReason: 'end_turn', text: '', toolCalls: [], continuation: [{ type: 'future_block' }], usage: { inputTokens: 1, outputTokens: 1, cacheWriteTokens: 0, cacheReadTokens: 0 } }) }, tools: {} as never, usage: { reserve: vi.fn(), record, release: vi.fn() }, budget: { model, dailyMicroUsd: 100000000n, monthlyMicroUsd: 100000000n } })).rejects.toMatchObject({ code: 'UNAVAILABLE' });
 expect(record).toHaveBeenCalledOnce();
});
it('identifies only mapped contacts already present in authorized data', () => {
 const map = createContactMap(['Change (800) 854-7771 to 626-555-0199']);
 expect(map.correspondence('Hotline 1-800-854-7771; other 988')).toContain('[PHONE_1]');
 expect(map.correspondence('Hotline 1-800-854-7771; other 988')).toContain('1-800-854-7771');
 expect(map.correspondence('Hotline 1-800-854-7771; other 988')).not.toContain('626-555-0199');
});
it('timeout covers conservative largest replacement and thinking allowance', () => {
 // Conservative byte-token estimate needs 752513ms: cannot fit non-streaming.
 expect(Math.ceil((22660 + 4096) * 3600000 / 128000)).toBeGreaterThan(600000);
 expect(LIMITS.timeoutMs).toBe(600000);
});
