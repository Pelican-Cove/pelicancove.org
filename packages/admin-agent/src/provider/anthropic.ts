import Anthropic from '@anthropic-ai/sdk';
import { CALL_TIMEOUT_MS } from './limits.js';
import type { MessageParam, Tool } from '@anthropic-ai/sdk/resources/messages';
import { ModelError, validateReply } from './port.js';
import type { AdminModel, ModelReply, ModelRequest } from './port.js';
import { price } from './pricing.js';
export class AnthropicModel implements AdminModel {
 private readonly client: Anthropic;
 private readonly model: string;
 constructor(config: { apiKey: string; model: string; fetch?: typeof fetch }) {
  if (!config.apiKey?.trim() || price(config.model).retired) throw new ModelError('UNAVAILABLE', true);
  this.model = config.model;
  this.client = new Anthropic({ apiKey: config.apiKey, maxRetries: 0, timeout: CALL_TIMEOUT_MS, logLevel: 'off', openTelemetry: false, ...(config.fetch ? { fetch: config.fetch } : {}) });
 }
 async complete(request: ModelRequest, { signal }: { signal: AbortSignal }): Promise<ModelReply> {
  if (signal.aborted) throw new ModelError('ABORTED', true);
  if (request.model !== this.model) throw new ModelError('FORBIDDEN', true);
  try {
   const response = await this.client.messages.create({ model: this.model, max_tokens: request.maxOutputTokens, system: request.system, messages: request.messages as MessageParam[], tools: request.tools as Tool[], stream: false }, { signal, maxRetries: 0 });
   if (!response.usage || !Number.isSafeInteger(response.usage.cache_creation_input_tokens === null ? 0 : response.usage.cache_creation_input_tokens) || !Number.isSafeInteger(response.usage.cache_read_input_tokens === null ? 0 : response.usage.cache_read_input_tokens)) throw new ModelError('UNAVAILABLE');
   const reply: ModelReply = { stopReason: response.stop_reason as ModelReply['stopReason'], text: response.content.filter(b => b.type === 'text').map(b => b.text).join(''), toolCalls: response.content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, name: b.name, input: b.input })), model: response.model, requestId: response._request_id ?? '', usage: { inputTokens: response.usage?.input_tokens, outputTokens: response.usage?.output_tokens, cacheWriteTokens: response.usage?.cache_creation_input_tokens ?? 0, cacheReadTokens: response.usage?.cache_read_input_tokens ?? 0 } };
   Object.defineProperty(reply, 'continuation', { value: response.content, enumerable: false });
   validateReply(reply, this.model, request.maxOutputTokens);
   return reply;
  } catch (error) {
   if (error instanceof ModelError) throw error;
   // No implicit retries. HTTP rejection is definite; connection failures/timeout are ambiguous.
   if (error instanceof Anthropic.APIError && [400, 401, 403, 404, 429].includes(error.status ?? 0)) {
    const retry = error.headers?.get('retry-after');
    const milliseconds = retry && /^\d+(?:\.\d+)?$/.test(retry) ? Number(retry) * 1000 : retry ? Date.parse(retry) - Date.now() : undefined;
    throw new ModelError(error.status === 429 ? 'RATE_LIMITED' : 'UNAVAILABLE', true, milliseconds !== undefined && Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : undefined);
   }
   throw new ModelError(signal.aborted ? 'ABORTED' : 'UNAVAILABLE');
  }
 }
}
