import type { Prisma } from '../../generated/prisma/client.js';
import type { EditorActor } from '../versions/types.js';
export function appendAudit(tx: Prisma.TransactionClient, actor: EditorActor, action: string, entityId: string, versionId: string, redactedReason?: string) {
 return tx.adminAuditLog.create({ data: { actorId: actor.editorId, actorType: 'human', action, entityId, versionId, requestId: actor.requestId, outcome: 'ok', redactedReason } });
}
