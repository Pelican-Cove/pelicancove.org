import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
export class GuardError extends Error {
    constructor(public readonly code: string, public readonly reason: string = code.toLowerCase()) { super(code); }
}
export function checkOrigin(request: Request, origin: string) { if (request.headers.get('origin') !== origin)
    throw new GuardError('FORBIDDEN', 'origin'); }
export function checkCsrf(token: string | null | undefined, expectedHash: string) { const actual = createHash('sha256').update(token ?? '').digest('hex'); if (!token || expectedHash.length !== 64 || !timingSafeEqual(Buffer.from(actual), Buffer.from(expectedHash)))
    throw new GuardError('FORBIDDEN', 'csrf'); }
export function clientAddress(request: Request, trustedHops: number): string {
    if (!Number.isSafeInteger(trustedHops) || trustedHops < 1 || trustedHops > 10)
        throw new GuardError('PROVIDER_UNAVAILABLE');
    const values = request.headers.get('x-forwarded-for')?.split(',').map(value => value.trim()) ?? [];
    if (values.length < trustedHops || values.length > 100)
        throw new GuardError('PROVIDER_UNAVAILABLE');
    const selected = values[values.length - trustedHops]!;
    const version = isIP(selected);
    if (!version || selected.includes('%'))
        throw new GuardError('PROVIDER_UNAVAILABLE');
    if (version === 4)
        return selected;
    // WHATWG URL canonicalizes IPv6; expand before taking the network /64.
    const canonical = new URL(`http://[${selected}]/`).hostname.slice(1, -1);
    const halves = canonical.split('::');
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves[1] ? halves[1].split(':') : [];
    const groups = halves.length === 2 ? [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right] : left;
    const words = groups.map(value => Number.parseInt(value, 16));
    if (words.slice(0, 5).every(value => value === 0) && words[5] === 0xffff) {
        return [words[6]! >>> 8, words[6]! & 255, words[7]! >>> 8, words[7]! & 255].join('.');
    }
    return groups.slice(0, 4).map(value => value.padStart(4, '0')).join(':') + '::/64';
}
export const ipHash = (key: string, ip: string) => createHmac('sha256', key).update(ip).digest('hex');
export async function readBody(request: Request, limit = 4096): Promise<Record<string, unknown>> {
    const reader = request.body?.getReader();
    let size = 0;
    const chunks: Uint8Array[] = [];
    if (Number(request.headers.get('content-length')) > limit)
        throw new GuardError('VALIDATION');
    if (reader) {
        try {
            while (true) {
                const item = await reader.read();
                if (item.done)
                    break;
                size += item.value.byteLength;
                if (size > limit) {
                    await reader.cancel();
                    throw new GuardError('VALIDATION');
                }
                chunks.push(item.value);
            }
        }
        finally {
            reader.releaseLock();
        }
    }
    try {
        const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['csrfToken', 'returnPath'].includes(key)))
            throw new Error();
        return value as Record<string, unknown>;
    }
    catch {
        throw new GuardError('VALIDATION');
    }
}
export const adminHeaders = { 'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", 'x-frame-options': 'DENY', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' };
export function safeError(error: unknown, requestId: string) { const raw = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'PROVIDER_UNAVAILABLE'; const statuses: Record<string, number> = { VALIDATION: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, RATE_LIMITED: 429, CONFLICT: 409 }; const code = Object.hasOwn(statuses, raw) ? raw : 'PROVIDER_UNAVAILABLE'; return Response.json({ error: { code, message: 'Request could not be completed.', requestId } }, { status: statuses[code] ?? 503, headers: { ...adminHeaders, 'x-request-id': requestId } }); }
export function cookie(request: Request, name: string) { return request.headers.get('cookie')?.split(';').map(x => x.trim()).find(x => x.startsWith(name + '='))?.slice(name.length + 1) ?? ''; }
export function secureCookie(name: string, value: string, maxAge: number) { return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`; }
