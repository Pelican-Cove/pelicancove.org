import { afterEach, expect, it, vi } from 'vitest';
import * as api from '../src/index.js';
import { AnthropicModel } from '../src/provider/anthropic.js';
import { FakeModel } from '../src/provider/fake.js';
import { DEFAULT_MODEL } from '../src/provider/pricing.js';
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
it('removes unbudgeted scaffold entry point', () => expect(api).not.toHaveProperty('requestDraft'));
it('uses owner-approved Sonnet 5.6 default without transport contact', () => {
 const fetch = vi.fn(() => { throw new Error('unmatched network'); });
 expect(DEFAULT_MODEL).toBe('claude-sonnet-5-6');
 expect(() => new AnthropicModel({ apiKey: 'fake-test-key', model: DEFAULT_MODEL, fetch })).not.toThrow();
 expect(fetch).not.toHaveBeenCalled();
});
it('rejects retired Sonnet 4.5 before transport contact', () => {
 const fetch = vi.fn(() => { throw new Error('unmatched network'); });
 expect(() => new AnthropicModel({ apiKey: 'fake-test-key', model: 'claude-sonnet-4-5-20250929', fetch })).toThrow('UNAVAILABLE');
 expect(fetch).not.toHaveBeenCalled();
});
it('rejects unknown model and absent key', () => {
 expect(() => new AnthropicModel({ apiKey: '', model: DEFAULT_MODEL })).toThrow('UNAVAILABLE');
 expect(() => new AnthropicModel({ apiKey: 'fake-test-key', model: 'unknown' })).toThrow('UNAVAILABLE');
});
const request = { model: 'claude-sonnet-5-6', system: 'Draft only', messages: [{ role: 'user' as const, content: 'Draft' }], tools: [], maxOutputTokens: 100 };
const body = { id: 'msg_1', type: 'message', role: 'assistant', model: request.model, content: [{ type: 'thinking', thinking: 'canary-private', signature: 'hidden' }, { type: 'text', text: 'Draft only' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 4, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } };
it('uses SDK transport once and discards hidden reasoning', async () => {
 vi.stubEnv('ANTHROPIC_LOG', 'debug');
 const logs = ['log', 'debug', 'info', 'warn', 'error'].map(name => vi.spyOn(console, name as 'log').mockImplementation(() => {}));
 const transport = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'request-id': 'request_1' } }));
 const model = new AnthropicModel({ apiKey: 'fake-test-key', model: request.model, fetch: transport });
 const result = await model.complete(request, { signal: new AbortController().signal });
 expect(transport).toHaveBeenCalledTimes(1); expect(result.text).toBe('Draft only'); expect(JSON.stringify(result)).not.toContain('canary-private');
 for (const log of logs) expect(log).not.toHaveBeenCalled();
});
it.each([{ ...body, model: 'wrong' }, { ...body, usage: undefined }, { ...body, usage: { input_tokens: 1, output_tokens: 1 } }])('rejects malformed provider reply without raw error leakage', async response => {
 const transport = vi.fn().mockResolvedValue(new Response(JSON.stringify(response), { headers: { 'content-type': 'application/json', 'request-id': 'request_1' } }));
 const model = new AnthropicModel({ apiKey: 'fake-test-key', model: request.model, fetch: transport });
 await expect(model.complete(request, { signal: new AbortController().signal })).rejects.toMatchObject({ code: 'UNAVAILABLE' });
});
it.each([429, 503])('does not retry HTTP %s behind accounting', async status => {
 const transport = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'canary-private' } }), { status, headers: { 'content-type': 'application/json', 'retry-after': '1' } })));
 const model = new AnthropicModel({ apiKey: 'fake-test-key', model: request.model, fetch: transport });
 await expect(model.complete(request, { signal: new AbortController().signal })).rejects.toMatchObject({ code: status === 429 ? 'RATE_LIMITED' : 'UNAVAILABLE' }); expect(transport).toHaveBeenCalledTimes(1);
});
it('normalizes explicitly null cache usage to zero', async () => {
 const transport = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...body, usage: { ...body.usage, cache_creation_input_tokens: null, cache_read_input_tokens: null } }), { headers: { 'content-type': 'application/json', 'request-id': 'request_null' } }));
 const model = new AnthropicModel({ apiKey: 'fake-test-key', model: request.model, fetch: transport });
 expect((await model.complete(request, { signal: new AbortController().signal })).usage).toMatchObject({ cacheWriteTokens: 0, cacheReadTokens: 0 });
});
it('rejects fake in production', () => { vi.stubEnv('NODE_ENV', 'production'); expect(() => new FakeModel([])).toThrow('FORBIDDEN'); });
