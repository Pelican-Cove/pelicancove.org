import { expect, it, vi } from 'vitest';
import { packageHealth, requestDraft } from '../src/index.js';
it('reports package health', () => expect(packageHealth()).toBe('ok'));
it('uses injected provider and returns draft only', async () => {
 const create = vi.fn().mockResolvedValue({ content: [{ type: 'text', text: 'Draft copy' }] });
 expect(await requestDraft('Improve heading', { messages: { create } }, 'test-model')).toBe('Draft copy');
 expect(create).toHaveBeenCalledWith({ model: 'test-model', max_tokens: 512, messages: [{ role: 'user', content: 'Improve heading' }] });
});
