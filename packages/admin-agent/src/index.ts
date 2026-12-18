import Anthropic from '@anthropic-ai/sdk';
export * from './contracts/content.js';
export * from './contracts/mods.js';
export { createToolRegistry } from './tools/registry.js';
export function packageHealth(): 'ok' { return 'ok'; }
export interface DraftProvider { messages: { create(input: { model: string; max_tokens: number; messages: { role: 'user'; content: string }[] }): Promise<{ content: { type: string; text?: string }[] }> } }
export async function requestDraft(prompt: string, provider: DraftProvider = new Anthropic(), model = process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-4-5-20250929'): Promise<string> {
 const response = await provider.messages.create({ model, max_tokens: 512, messages: [{ role: 'user', content: prompt }] });
 return response.content.filter(block => block.type === 'text').map(block => block.text ?? '').join('');
}
