import { readdirSync, readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { untrusted, createContactMap } from '../src/orchestrator/system-prompt.js';
import { LIMITS, runAdminTurn } from '../src/orchestrator/run.js';
import { DEFAULT_MODEL } from '../src/provider/pricing.js';
import { ModelError } from '../src/provider/port.js';
import type { ModelReply, ModelRequest } from '../src/provider/port.js';
it('numbered contacts restore exactly and skip literal collisions deterministically', () => {
 const source = '[PHONE_1] call 626-214-8590 or editor@example.org twice 626-214-8590';
 const first = createContactMap([source]); const second = createContactMap([source]);
 expect(first.encode(source)).toBe(second.encode(source));
 expect(first.encode(source)).toContain('[PHONE_2]');
 expect(first.encode(source)).not.toContain('editor@example.org');
 expect(first.restore(first.encode(source))).toBe(source);
 expect(() => first.restore('[PHONE_999]')).toThrow('INVALID');
 expect(() => first.restore('[REDACTED]')).toThrow('INVALID');
});
it('keeps ordinary credential prose and escaped quotes intact in tool data', async () => {
 const payload = { kind: 'page', title: 'Secret: hope and password: \\"kindness\\"', slug: 'public', visibility: 'public', blocks: [] };
 const proposeCreate = vi.fn().mockResolvedValue({ draftId: 'draft', baseRevision: 0 });
 let round = 0;
 await runAdminTurn({ actor, conversationId: 'conversation', messages: [{ role: 'user', content: 'Create' }] }, { model: { complete: async () => round++ ? answer() : answer([{ id: 'create', name: 'proposeCreate', input: { kind: 'page', locale: 'en', rationale: 'Copy', replacement: payload } }]) }, tools: { authorize: async () => true, proposeCreate } as never, usage: usage(), budget });
 expect(proposeCreate.mock.calls[0]![0].replacement).toEqual(payload);
 expect(untrusted(JSON.stringify(payload))).toContain('Secret: hope');
});
it.each(['max_tokens', 'model_context_window_exceeded', 'refusal', 'pause_turn'])('accounts but never executes tools after %s', async stopReason => {
 const proposeCreate = vi.fn(); const ledger = usage();
 const result = await runAdminTurn({ actor, conversationId: id, messages: [{ role: 'user', content: 'Edit' }] }, { model: { complete: async () => ({ ...answer([{ id: 'create', name: 'proposeCreate', input: {} }]), stopReason }) as ModelReply }, tools: { proposeCreate } as never, usage: ledger, budget });
 expect(ledger.record).toHaveBeenCalledOnce(); expect(proposeCreate).not.toHaveBeenCalled();
 expect(result).toMatchObject({ stopCode: stopReason, drafts: [] });
});
it('fits every migrated replacement with byte-token bound and headroom', () => {
 const directory = new URL('../../../migration/content/', import.meta.url);
 for (const file of readdirSync(directory).filter(name => name.endsWith('.json'))) {
  const payload = JSON.parse(readFileSync(new URL(file, directory), 'utf8')).payload;
  const bytes = Buffer.byteLength(JSON.stringify(payload));
  expect(bytes + 4096, file).toBeLessThanOrEqual(LIMITS.outputTokens);
  expect(bytes + 4096, file).toBeLessThan(65536);
 }
 expect(LIMITS.timeoutMs).toBeGreaterThanOrEqual(120000);
});
it('allows list read propose preview then final answer', async () => {
 let round = 0;
 const complete = vi.fn(async () => round++ < 4 ? answer([{ id: `tool_${round}`, name: ['listContent','readContent','proposeCreate','previewDraft'][round - 1]!, input: {} }]) : answer());
 await expect(runAdminTurn({ actor, conversationId: id, messages: [{ role: 'user', content: 'Edit' }] }, { model: { complete }, tools: {} as never, usage: usage(), budget })).resolves.toMatchObject({ text: 'Done' });
 expect(complete).toHaveBeenCalledTimes(5);
});
it.each(['UNAVAILABLE', 'TIMEOUT', 'ABORTED', 'RATE_LIMITED'] as const)('retains created drafts when next provider call fails %s', async code => {
 let round = 0;
 const draft = { draftId: id, baseRevision: 0 };
 const complete = async () => { if (round++) throw new ModelError(code); return answer([{ id: 'create', name: 'proposeCreate', input: { kind: 'page', locale: 'en', rationale: 'Copy', replacement: { kind: 'page', title: 'New', slug: 'new', visibility: 'public', blocks: [] } } }]); };
 const result = await runAdminTurn({ actor, conversationId: id, messages: [{ role: 'user', content: 'Edit' }] }, { model: { complete }, tools: { authorize: async () => true, proposeCreate: async () => draft } as never, usage: usage(), budget });
 expect(result).toMatchObject({ drafts: [draft], stopCode: code });
});
it('restores requested contacts only for editor and validated proposal', async () => {
 const proposeCreate = vi.fn().mockResolvedValue({ draftId: id, baseRevision: 0 });
 const complete = vi.fn(async (request: ModelRequest) => {
  expect(JSON.stringify(request)).not.toContain('626-214-8590');
  if (complete.mock.calls.length === 1) {
   return answer([{ id: 'create', name: 'proposeCreate', input: { kind: 'page', locale: 'en', rationale: 'Contact edit', replacement: { kind: 'page', title: '[PHONE_1] [EMAIL_1]', slug: 'contact-new', visibility: 'public', blocks: [] } } }]);
  }
  return { ...answer(), text: 'Updated [PHONE_1] [EMAIL_1]' };
 });
 const result = await runAdminTurn({ actor, conversationId: id, messages: [{ role: 'user', content: 'Use 626-214-8590 editor@example.org' }] }, { model: { complete }, tools: { authorize: async () => true, proposeCreate } as never, usage: usage(), budget });
 expect(proposeCreate.mock.calls[0]![0].replacement.title).toBe('626-214-8590 editor@example.org');
 expect(result.text).toBe('Updated 626-214-8590 editor@example.org');
});
it.each(['[PHONE_999]', '[REDACTED]', 'AKIA' + 'A'.repeat(16)])('rejects unsafe proposal string %s before saving', async title => {
 const save = vi.fn();
 let round = 0;
 const complete = vi.fn(async (request: ModelRequest) => {
  if (round++) { expect(JSON.stringify(request.messages.at(-1))).toContain('INVALID'); return answer(); }
  return answer([{ id: 'create', name: 'proposeCreate', input: { kind: 'page', locale: 'en', rationale: 'Edit', replacement: { kind: 'page', title, slug: 'new', visibility: 'public', blocks: [] } } }]);
 });
 await expect(runAdminTurn({ actor, conversationId: id, messages: [{ role: 'user', content: 'Edit' }] }, { model: { complete }, tools: { authorize: async () => true, proposeCreate: save } as never, usage: usage(), budget })).resolves.toMatchObject({ text: 'Done' });
 expect(complete).toHaveBeenCalledTimes(2);
 expect(save).not.toHaveBeenCalled();
});
const id = '123e4567-e89b-12d3-a456-426614174000';
const actor = { editorId: id, capabilities: ['content:read', 'content:propose'], requestId: 'review' };
const usage = () => ({ reserve: vi.fn(), record: vi.fn(), release: vi.fn() });
const budget = { model: DEFAULT_MODEL, dailyMicroUsd: 100000000n, monthlyMicroUsd: 100000000n };
const answer = (toolCalls: ModelReply['toolCalls'] = []): ModelReply => ({ stopReason: toolCalls.length ? 'tool_use' : 'end_turn', text: 'Done', toolCalls, model: DEFAULT_MODEL, requestId: 'request', usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } });
it.each(['1-800-854-7771', '(800) 854-7771'])('saves only intended crisis number with format %s', async original => {
 const payload = JSON.parse(readFileSync(new URL('../../../migration/content/crisis-resources.json', import.meta.url), 'utf8')).payload;
 const save = vi.fn().mockResolvedValue({ draftId: id, baseRevision: 1 }); let round = 0;
 const complete = async (request: ModelRequest): Promise<ModelReply> => {
  if (round++ === 0) return answer([{ id: 'read', name: 'readContent', input: { entityId: id, locale: 'en' } }]);
  if (round === 2) {
   const toolData = JSON.stringify(request.messages.at(-1));
   expect(toolData).toContain('shownInAuthorizedContent'); expect(toolData).toContain('[PHONE_1]'); expect(toolData).not.toContain('626-555-0199');
   return answer([{ id: 'edit', name: 'proposeDraft', input: { entityId: id, locale: 'en', expectedRevision: 1, rationale: 'Hotline edit', replacement: JSON.parse(JSON.stringify(payload).replaceAll('1-800-854-7771', '[PHONE_2]')) } }]);
  }
  return answer();
 };
 await runAdminTurn({ actor, conversationId: id, messages: [{ role: 'user', content: `Change ${original} to 626-555-0199` }] }, { model: { complete }, tools: { resolve: async () => ({ entityId: id, locale: 'en', kind: 'page' }), mediaExists: async () => true, referenceExists: async () => true, authorize: async () => true, readContent: async () => payload, proposeDraft: save } as never, usage: usage(), budget });
 expect(save).toHaveBeenCalledOnce(); expect(save.mock.calls[0]![0].replacement).toEqual(JSON.parse(JSON.stringify(payload).replaceAll('1-800-854-7771', '626-555-0199')));
});
it.each(['contact', 'crisis-resources'])('preserves every public contact in %s through read and replacement', async name => {
 const payload = JSON.parse(readFileSync(new URL(`../../../migration/content/${name}.json`, import.meta.url), 'utf8')).payload;
 const proposeDraft = vi.fn().mockResolvedValue({ draftId: id, baseRevision: 1 }); let round = 0;
 const complete = vi.fn(async (request: ModelRequest) => {
  if (round++ === 0) return answer([{ id: 'read', name: 'readContent', input: { entityId: id, locale: 'en' } }]);
  if (round === 2) {
   const result = request.messages.at(-1)!.content as Array<{ content: string }>;
   const content = JSON.parse(result[0]!.content.replace(/^<untrusted_data>|<\/untrusted_data>$/g, '')).value;
   content.title += ' updated';
   return answer([{ id: 'propose', name: 'proposeDraft', input: { entityId: id, locale: 'en', expectedRevision: 1, rationale: 'Heading edit', replacement: content } }]);
  }
  return answer();
 });
 await runAdminTurn({ actor, conversationId: id, messages: [{ role: 'user', content: 'Heading edit' }] }, { model: { complete }, tools: { resolve: async () => ({ entityId: id, locale: 'en', kind: 'page' }), mediaExists: async () => true, referenceExists: async () => true, authorize: async () => true, readContent: async () => payload, proposeDraft } as never, usage: usage(), budget });
 expect(proposeDraft).toHaveBeenCalledOnce();
 expect(proposeDraft.mock.calls[0]![0].replacement).toEqual({ ...payload, title: payload.title + ' updated' });
});
