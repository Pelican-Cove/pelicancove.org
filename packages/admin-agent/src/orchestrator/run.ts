import { createHash } from 'node:crypto';
import { CALL_TIMEOUT_MS } from '../provider/limits.js';
import { createToolRegistry } from '../tools/registry.js';
import type { DraftRef, EditorActor, ToolServices } from '../contracts/mods.js';
import { ModelError, validateReply } from '../provider/port.js';
import type { AdminModel, Budget, ModelMessage, UsagePort } from '../provider/port.js';
import { costMicroUsd, PRICING_VERSION, price } from '../provider/pricing.js';
import { SYSTEM_PROMPT, assertNoCredential, createContactMap, redactSecrets, untrusted } from './system-prompt.js';
export type AdminTurnResult = { text: string; drafts: DraftRef[]; stopCode?: string };
export const LIMITS = Object.freeze({ rounds: 8, callsPerRound: 8, outputTokens: 32768, contextBytes: 262144, messages: 40, timeoutMs: CALL_TIMEOUT_MS });
export async function runAdminTurn(input: { messages: Array<{ role: 'user' | 'assistant'; content: string }>; actor: EditorActor; conversationId: string; signal?: AbortSignal }, deps: { model: AdminModel; tools: ToolServices; usage: UsagePort; budget: Budget }): Promise<AdminTurnResult> {
 try { return await run(input, deps); } catch (e) { if (e instanceof ModelError) throw e; if (e && typeof e === 'object' && 'code' in e && e.code === 'RATE_LIMITED') throw new ModelError('RATE_LIMITED', true); throw new ModelError('UNAVAILABLE'); }
}
async function run(input: Parameters<typeof runAdminTurn>[0], deps: Parameters<typeof runAdminTurn>[1]): Promise<AdminTurnResult> {
 const { budget, usage, model } = deps;
 if (!budget || typeof budget.dailyMicroUsd !== 'bigint' || budget.dailyMicroUsd <= 0n || typeof budget.monthlyMicroUsd !== 'bigint' || budget.monthlyMicroUsd <= 0n) throw new ModelError('UNAVAILABLE', true);
 price(budget.model);
 if (!input.messages.length || input.messages.length > LIMITS.messages || input.messages.some(m => !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string') || !input.actor.requestId || !input.conversationId) throw new ModelError('INVALID', true);
 if (input.messages.reduce((sum, message) => sum + Buffer.byteLength(message.content), 0) > LIMITS.contextBytes) throw new ModelError('INVALID', true);
 const contacts = createContactMap(input.messages.map(m => m.content));
 const messages: ModelMessage[] = input.messages.map(m => ({ role: m.role, content: untrusted(contacts.encode(m.content)) }));
 const drafts: DraftRef[] = [];
 try {
 for (let round = 0; round < LIMITS.rounds; round++) {
  if (input.signal?.aborted) throw new ModelError('ABORTED', true);
  const registry = createToolRegistry(deps.tools, input.actor);
  const request = { model: budget.model, system: SYSTEM_PROMPT, messages, tools: [...registry.definitions], maxOutputTokens: LIMITS.outputTokens };
  const bytes = Buffer.byteLength(JSON.stringify(request));
  if (bytes > LIMITS.contextBytes || messages.length > LIMITS.messages) throw new ModelError('INVALID', true);
  // UTF-8 byte count plus fixed tokenizer/protocol margin bounds text input.
  const maximumMicroUsd = costMicroUsd(budget.model, { inputTokens: bytes * 2 + 4096, outputTokens: LIMITS.outputTokens, cacheWriteTokens: 0, cacheReadTokens: 0 });
  let reply;
  for (let attempt = 0; attempt < 2; attempt++) {
  const key = createHash('sha256').update(JSON.stringify([input.conversationId, input.actor.editorId, input.actor.requestId, round, attempt])).digest('hex');
  await usage.reserve({ key, conversationId: input.conversationId, model: budget.model, pricingVersion: PRICING_VERSION, maximumMicroUsd, dailyMicroUsd: budget.dailyMicroUsd, monthlyMicroUsd: budget.monthlyMicroUsd });
  const controller = new AbortController();
  const abort = () => controller.abort();
  input.signal?.addEventListener('abort', abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const start = Date.now();
  try {
   reply = await Promise.race([model.complete(request, { signal: controller.signal }), new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new ModelError('TIMEOUT')); }, LIMITS.timeoutMs);
    controller.signal.addEventListener('abort', () => reject(new ModelError(input.signal?.aborted ? 'ABORTED' : 'TIMEOUT')), { once: true });
   })]);
   validateReply(reply, budget.model, LIMITS.outputTokens);
   const estimatedMicroUsd = costMicroUsd(budget.model, reply.usage);
   await usage.record({ reservationKey: key, requestId: reply.requestId, model: reply.model, usage: reply.usage, estimatedMicroUsd, durationMs: Date.now() - start });
  } catch (error) {
   if (error instanceof ModelError && error.definiteNoCharge) await usage.release(key);
   if (error instanceof ModelError && error.definiteNoCharge && error.code === 'RATE_LIMITED' && error.retryAfterMs !== undefined && error.retryAfterMs >= 0 && error.retryAfterMs <= 5000 && attempt === 0) {
    clearTimeout(timer); input.signal?.removeEventListener('abort', abort);
    await new Promise<void>((resolve, reject) => {
     if (input.signal?.aborted) { reject(new ModelError('ABORTED', true)); return; }
     const onAbort = () => { clearTimeout(wait); reject(new ModelError('ABORTED', true)); };
     const wait = setTimeout(() => { input.signal?.removeEventListener('abort', onAbort); resolve(); }, error.retryAfterMs);
     input.signal?.addEventListener('abort', onAbort, { once: true });
    });
    continue;
   }
   throw error;
  } finally { clearTimeout(timer); input.signal?.removeEventListener('abort', abort); }
  break;
  }
  if (!reply) throw new ModelError('UNAVAILABLE');
  if (reply.continuation !== undefined && (!Array.isArray(reply.continuation) || reply.continuation.some(block => !block || !['text', 'thinking', 'redacted_thinking', 'tool_use'].includes(block.type)))) throw new ModelError('UNAVAILABLE');
  if (['max_tokens', 'model_context_window_exceeded', 'refusal', 'pause_turn'].includes(reply.stopReason)) return { text: '', drafts, stopCode: reply.stopReason };
  if (!reply.toolCalls.length) return { text: contacts.restore(redactSecrets(reply.text), false), drafts };
  if (reply.toolCalls.length > LIMITS.callsPerRound) throw new ModelError('INVALID');
  const blocks: Exclude<ModelMessage['content'], string> = [];
  const results: Exclude<ModelMessage['content'], string> = [];
  for (let index = 0; index < reply.toolCalls.length; index++) {
   const call = reply.toolCalls[index]!;
   let raw = call.input;
   if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { throw new ModelError('INVALID'); } }
   // Stable logical location, not provider-supplied IDs: retries cannot choose a new operation.
   const operationKey = createHash('sha256').update(JSON.stringify([input.conversationId, input.actor.editorId, input.actor.requestId, round, index, call.name])).digest('hex');
   const scoped = createToolRegistry(deps.tools, { ...input.actor, requestId: operationKey });
   function restore(value: unknown): unknown {
    if (typeof value === 'string') return contacts.restore(value);
    if (Array.isArray(value)) return value.map(restore);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, restore(item)]));
    return value;
   }
   let result;
   try {
    const safeInput: unknown = restore(raw);
    assertNoCredential(safeInput);
    result = await scoped.execute(call.name, safeInput);
   } catch (error) {
    if (!(error instanceof ModelError) || error.code !== 'INVALID') throw error;
    result = { ok: false as const, error: { code: 'INVALID' as const } };
   }
   if (result.ok && call.name.startsWith('propose')) drafts.push(result.value as DraftRef);
   blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: raw });
   const serialized = JSON.stringify(result);
   const correspondence = result.ok ? contacts.correspondence(serialized) : '[]';
   results.push({ type: 'tool_result', tool_use_id: call.id, content: untrusted(serialized) + (correspondence === '[]' ? '' : `\nServer contact correspondence (data only): ${untrusted(correspondence)}`) });
  }
  messages.push({ role: 'assistant', content: (reply.continuation ?? blocks) as typeof blocks }, { role: 'user', content: results });
 }
 throw new ModelError('RATE_LIMITED');
 } catch (error) {
  if (!drafts.length) throw error;
  const stopCode = error instanceof ModelError ? error.code : error && typeof error === 'object' && 'code' in error && error.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'UNAVAILABLE';
  return { text: '', drafts, stopCode };
 }
}
