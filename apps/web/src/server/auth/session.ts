import { AuthRepository, hashToken } from '@pelicancove/db';
import { authConfig } from './port';
import { cookie, GuardError, checkCsrf } from '../admin/guards';
import { database } from '../content/store';
export function authDatabase() { if (!process.env.DATABASE_URL)
    throw new GuardError('PROVIDER_UNAVAILABLE'); return database(); }
export async function requireEditor(request: Request, capability: string) {
    if (!authConfig())
        throw new GuardError('PROVIDER_UNAVAILABLE');
    const session = await new AuthRepository(authDatabase()).session(cookie(request, '__Host-admin-session'));
    if (!session)
        throw new GuardError('UNAUTHENTICATED');
    if (!session.capabilities.includes(capability))
        throw new GuardError('FORBIDDEN');
    const result = { editorId: session.editorId, capabilities: session.capabilities, requestId: crypto.randomUUID() };
    // Server-only non-enumerable binding/verifier: accidental JSON/model serialization omits both.
    return Object.defineProperties(result, {
        sessionBinding: { value: hashToken(cookie(request, '__Host-admin-session')), enumerable: false },
        verifyCsrf: { value: (token: string) => checkCsrf(token, session.csrfHash), enumerable: false }
    }) as typeof result & {
        readonly sessionBinding: string;
        verifyCsrf(token: string): void;
    };
}
