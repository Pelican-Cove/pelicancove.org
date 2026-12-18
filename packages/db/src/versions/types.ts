import type { ContentPayload, Target } from '../content/types.js';
export type EditorActor = { editorId: string; capabilities: readonly string[]; requestId: string };
export type DraftRef = { draftId: string; baseRevision: number };
export type DraftInput = Target & { expectedRevision: number; replacement: ContentPayload; rationale: string; operationKey: string };
export type RevertInput = Target & { sourceVersionId: string; expectedRevision: number; rationale: string; operationKey: string };
export type CreateInput = Omit<DraftInput, 'entityId' | 'expectedRevision'> & { kind: ContentPayload['kind'] };
export type PreviewData = DraftRef & { digest: string; before: ContentPayload | null; after: ContentPayload; changes: Array<{ path: string; before: unknown; after: unknown }>; canonicalPath: string };
export type PublishInput = { draftId: string; expectedRevision: number; previewDigest: string };
export type PublishResult = Target & { versionId: string; revision: number; canonicalPath: string };
export class VersionError extends Error {
 constructor(public readonly code: 'CONFLICT' | 'FORBIDDEN' | 'NOT_FOUND' | 'INVALID', message: string = code) { super(message); }
}
