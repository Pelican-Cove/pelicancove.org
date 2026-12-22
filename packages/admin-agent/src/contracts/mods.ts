import { z } from 'zod';
import { contentSchema, kindSchema, localeSchema, uuidSchema } from './content.js';
import type { ContentKind, ContentPage, ContentPayload, ContentQuery, Locale, PublishedContent, Target } from './content.js';
const target = { entityId: uuidSchema, locale: localeSchema };
const pagination = { cursor: z.string().min(1).max(1024).optional(), limit: z.number().int().min(1).max(50) };
const rationale = z.string().min(1).max(2000);
const revision = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const modSchemas = {
 listContent: z.strictObject({ kind: kindSchema, locale: localeSchema, ...pagination }),
 readContent: z.strictObject(target),
 listVersions: z.strictObject({ ...target, ...pagination }),
 readVersion: z.strictObject({ versionId: uuidSchema }),
 proposeDraft: z.strictObject({ ...target, expectedRevision: revision, replacement: contentSchema, rationale }),
 proposeCreate: z.strictObject({ kind: kindSchema, locale: localeSchema, replacement: contentSchema, rationale }).refine(input => input.kind === input.replacement.kind, 'Kind mismatch'),
 previewDraft: z.strictObject({ draftId: uuidSchema }),
 proposeRevert: z.strictObject({ ...target, sourceVersionId: uuidSchema, expectedRevision: revision, rationale })
} as const;
export type ToolName = keyof typeof modSchemas;
export type ToolInputs = { [K in ToolName]: z.infer<(typeof modSchemas)[K]> };
export type EditorActor = { editorId: string; capabilities: readonly string[]; requestId: string };
export type DraftRef = { draftId: string; baseRevision: number };
export type Preview = DraftRef & { digest: string; changes: Array<{ path: string; before: unknown; after: unknown }>; previewUrl: string; expiresAt: string };
export type ContentVersion = Target & { kind: ContentKind; versionId: string; state: 'draft' | 'published' | 'superseded'; baseRevision: number; rationale: string; payload: ContentPayload };
export type VersionPage = { items: ContentVersion[]; nextCursor?: string };
export type PublishResult = Target & { versionId: string; revision: number; canonicalPath: string };
export type ToolOutputs = { listContent: ContentPage; readContent: PublishedContent | null; listVersions: VersionPage; readVersion: ContentVersion | null; proposeDraft: DraftRef; proposeCreate: DraftRef; previewDraft: Preview; proposeRevert: DraftRef };
export type ToolErrorCode = 'FORBIDDEN' | 'INVALID' | 'NOT_FOUND' | 'CONFLICT' | 'UNAVAILABLE';
export type ToolResult<T = ToolOutputs[ToolName]> = { ok: true; value: T } | { ok: false; error: { code: ToolErrorCode } };
export type Resource = Target & { kind: ContentKind; editorId?: string };
// Implement these ports in trusted server code. Authorize must load current enabled editor
// and enforce kind/locale/entity capabilities on every call, including list queries.
export type ToolServices = {
 authorize(actor: EditorActor, capability: string, scope: Target | ContentQuery | { kind: ContentKind; locale: Locale }): Promise<boolean>;
 resolve(input: Target | { versionId: string } | { draftId: string }, actor: EditorActor): Promise<Resource | null>;
 mediaExists(mediaId: string, actor: EditorActor): Promise<boolean>;
 referenceExists(entityId: string, kind: 'team' | 'event', actor: EditorActor): Promise<boolean>;
} & { [K in ToolName]: (input: ToolInputs[K], actor: EditorActor, context?: { operationKey: string }) => Promise<ToolOutputs[K]> };
