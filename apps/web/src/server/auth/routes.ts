import { randomBytes, randomUUID } from 'node:crypto';
import { AuthRepository, hashToken } from '@pelicancove/db';
import { authConfig, returnPath } from './port';
import { GoogleOidc } from './google-oidc';
import { authDatabase } from './session';
import { adminHeaders, checkCsrf, checkOrigin, clientAddress, cookie, GuardError, ipHash, readBody, safeError, secureCookie } from '../admin/guards';
export async function authRoute(action: 'signin' | 'callback' | 'signout', request: Request, env: Record<string, string | undefined> = process.env, dependencies: {
    oidc?: GoogleOidc;
} = {}) {
    const requestId = randomUUID();
    let repository: AuthRepository | undefined;
    let actorId: string | undefined;
    let bucket: string | undefined;
    try {
        const config = authConfig(env);
        if (!config)
            throw new GuardError('PROVIDER_UNAVAILABLE');
        repository = new AuthRepository(authDatabase());
        const knownSession = await repository.session(cookie(request, '__Host-admin-session'));
        actorId = knownSession?.editorId;
        if (action !== 'signout') {
            const address = clientAddress(request, config.trustedHops);
            bucket = ipHash(config.ipKey, 'auth:' + address);
            await repository.rateLimit(bucket, 30, 60);
        }
        if (action === 'callback') {
            if (request.method !== 'GET')
                throw new GuardError('VALIDATION');
            const input = new URL(request.url);
            if (input.search.length > 4096)
                throw new GuardError('VALIDATION');
            const state = input.searchParams.get('state') ?? '';
            const browser = cookie(request, '__Host-admin-login');
            if (!/^[A-Za-z0-9_-]{43}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(browser))
                throw new GuardError('UNAUTHENTICATED');
            const login = await repository.consumeLogin(state, browser);
            // Canonical URL never uses request Host or forwarded proto/host.
            const callback = new URL('/api/admin/auth/callback', config.origin);
            callback.search = input.search;
            const identity = await (dependencies.oidc ?? new GoogleOidc(config)).callback(callback, { state, ...login });
            const editor = await repository.acceptIdentity(identity, requestId);
            await repository.rateLimit(ipHash(config.ipKey, 'editor:' + editor.id), 20, 60);
            const session = await repository.createSession(editor.id, cookie(request, '__Host-admin-session') || undefined, requestId);
            const response = new Response(null, { status: 303, headers: { ...adminHeaders, 'x-request-id': requestId, location: config.origin + returnPath(login.returnPath) } });
            response.headers.append('set-cookie', secureCookie('__Host-admin-session', session.token, 43200));
            response.headers.append('set-cookie', secureCookie('__Host-admin-csrf', session.csrf, 43200));
            response.headers.append('set-cookie', secureCookie('__Host-admin-login', '', 0));
            return response;
        }
        if (request.method !== 'POST')
            throw new GuardError('VALIDATION');
        checkOrigin(request, config.origin);
        const body = await readBody(request);
        if (action === 'signin') {
            checkCsrf(typeof body.csrfToken === 'string' ? body.csrfToken : null, hashToken(cookie(request, '__Host-admin-csrf')));
            const login = await repository.createLogin(returnPath(body.returnPath));
            const location = await (dependencies.oidc ?? new GoogleOidc(config)).authorization(login);
            await repository.audit('auth.signin.start', 'success', requestId);
            const response = Response.json({ authorizationUrl: location.href }, { headers: { ...adminHeaders, 'x-request-id': requestId } });
            response.headers.append('set-cookie', secureCookie('__Host-admin-login', login.browser, 300));
            return response;
        }
        const token = cookie(request, '__Host-admin-session');
        const session = await repository.session(token);
        if (!session)
            throw new GuardError('UNAUTHENTICATED');
        if (!session.capabilities.includes('content:read'))
            throw new GuardError('FORBIDDEN');
        checkCsrf(typeof body.csrfToken === 'string' ? body.csrfToken : null, session.csrfHash);
        await repository.rateLimit(ipHash(config.ipKey, 'editor:' + session.editorId), 20, 60);
        await repository.signOut(token, requestId);
        const response = Response.json({ ok: true }, { headers: { ...adminHeaders, 'x-request-id': requestId } });
        for (const name of ['__Host-admin-session', '__Host-admin-csrf', '__Host-admin-login'])
            response.headers.append('set-cookie', secureCookie(name, '', 0));
        return response;
    }
    catch (error) {
        if (repository) {
            const reason = error && typeof error === 'object' && 'reason' in error ? String(error.reason) : 'provider_unavailable';
            try {
                await repository.denial('auth.' + action, reason, requestId, actorId, bucket);
            }
            catch { /* Fail safely without raw errors. */ }
        }
        if (action === 'callback' && authConfig(env)) {
            const config = authConfig(env)!;
            const safe = safeError(error, requestId);
            const code = safe.status === 503 ? 'unavailable' : safe.status === 403 ? 'access' : 'expired';
            return new Response(null, { status: 303, headers: { ...adminHeaders, 'x-request-id': requestId, location: config.origin + '/admin?error=' + code, 'set-cookie': secureCookie('__Host-admin-login', '', 0) } });
        }
        const response = safeError(error, requestId);
        if (action === 'callback')
            response.headers.append('set-cookie', secureCookie('__Host-admin-login', '', 0));
        return response;
    }
}
export async function signInPage(request: Request) {
    const requestId = randomUUID();
    if (!authConfig())
        return safeError(null, requestId);
    const existing = cookie(request, '__Host-admin-csrf');
    const csrf = /^[A-Za-z0-9_-]{43}$/.test(existing) ? existing : randomBytes(32).toString('base64url');
    const nonce = randomBytes(24).toString('base64');
    const messages: Record<string, string> = { access: 'Not invited or access disabled.', expired: 'Sign-in expired. Please try again.', unavailable: 'Sign-in temporarily unavailable. Please try again later.' };
    const errorCode = new URL(request.url).searchParams.get('error') ?? '';
    const message = Object.hasOwn(messages, errorCode) ? messages[errorCode] : '';
    const html = `<!doctype html><html lang="en"><head><meta name="robots" content="noindex"><title>Staff sign-in</title></head><body><h1>Staff sign-in</h1><p>Administration remains disabled pending acceptance. No publishing or chat available.</p><button id="signin">Sign in with Google Workspace</button><p id="error" role="alert">${message}</p><script nonce="${nonce}">document.getElementById('signin').onclick=async()=>{const r=await fetch('/api/admin/auth/signin',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({csrfToken:'${csrf}'})});const d=await r.json();if(r.ok)location.assign(d.authorizationUrl);else document.getElementById('error').textContent='Sign-in unavailable';};</script></body></html>`;
    void request;
    return new Response(html, { headers: { ...adminHeaders, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`, 'set-cookie': secureCookie('__Host-admin-csrf', csrf, 43200), 'x-request-id': requestId } });
}
