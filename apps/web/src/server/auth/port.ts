export type AuthConfig = {
    origin: string;
    clientId: string;
    clientSecret: string;
    ipKey: string;
    trustedHops: number;
};
export function authConfig(env: Record<string, string | undefined> = process.env): AuthConfig | null {
    if ((env.ADMIN_TRUST_PROXY !== undefined && !['true', 'false'].includes(env.ADMIN_TRUST_PROXY)) || env.ADMIN_AUTH_ENABLED !== 'true' || Object.entries(env).some(([key, value]) => /TEST_AUTH|AUTH_TEST/.test(key) && value && value !== '0' && value !== 'false'))
        return null;
    const { ADMIN_AUTH_ORIGIN: origin, GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, ADMIN_IP_HASH_KEY: ipKey } = env;
    if (!origin || !clientId?.trim() || clientId.trim() !== clientId || !clientSecret?.trim() || clientSecret.trim() !== clientSecret || !ipKey || !/^[a-f0-9]{64}$/.test(ipKey))
        return null;
    try {
        const url = new URL(origin);
        if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password)
            return null;
    }
    catch {
        return null;
    }
    const trustedHops = Number(env.ADMIN_TRUSTED_PROXY_HOPS);
    if (!Number.isSafeInteger(trustedHops) || trustedHops < 1 || trustedHops > 10)
        return null;
    return { origin, clientId, clientSecret, ipKey, trustedHops };
}
// Task 10 adds destinations deliberately. Never accept an arbitrary redirect URL.
export function returnPath(value: unknown): '/admin' { void value; return '/admin'; }
export function validateWorkspaceClaims(claims: Record<string, unknown>, audience: string, nonce: string) {
    if (claims.iss !== 'https://accounts.google.com' || claims.aud !== audience || typeof claims.sub !== 'string' || !claims.sub || typeof claims.exp !== 'number' || claims.exp <= Date.now() / 1000 || claims.nonce !== nonce || claims.email_verified !== true || claims.hd !== 'pelicancove.org' || typeof claims.email !== 'string' || !/^[^\s@]+@pelicancove\.org$/i.test(claims.email))
        throw new Error('UNAUTHENTICATED');
    return { subject: claims.sub, email: claims.email.toLowerCase() };
}
