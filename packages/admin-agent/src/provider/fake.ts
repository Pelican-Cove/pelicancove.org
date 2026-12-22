import { ModelError } from './port.js';
import type { AdminModel, ModelReply, ModelRequest } from './port.js';
export class FakeModel implements AdminModel {
 readonly calls: ModelRequest[] = [];
 constructor(private readonly replies: readonly ModelReply[]) {
  if (process.env.NODE_ENV === 'production') throw new ModelError('FORBIDDEN', true);
 }
 async complete(request: ModelRequest, { signal }: { signal: AbortSignal }): Promise<ModelReply> {
  if (process.env.NODE_ENV === 'production') throw new ModelError('FORBIDDEN', true);
  if (signal.aborted) throw new ModelError('ABORTED', true);
  this.calls.push(structuredClone(request));
  const reply = this.replies[this.calls.length - 1];
  if (!reply) throw new ModelError('UNAVAILABLE', true);
  return structuredClone(reply);
 }
}
