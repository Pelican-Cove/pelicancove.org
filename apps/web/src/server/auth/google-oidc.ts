import * as oidc from 'openid-client';
import { validateWorkspaceClaims } from './port';
import type { AuthConfig } from './port';
import { GuardError } from '../admin/guards';
function providerError(error: unknown): never {
    if (error instanceof oidc.ResponseBodyError && ['invalid_client', 'unauthorized_client'].includes(error.error))
        throw new GuardError('PROVIDER_UNAVAILABLE', 'provider_configuration');
    if (error instanceof TypeError || (error instanceof DOMException && ['AbortError', 'TimeoutError'].includes(error.name)) || (error instanceof oidc.ClientError && error.code === 'OAUTH_TIMEOUT'))
        throw new GuardError('PROVIDER_UNAVAILABLE');
    if (error instanceof oidc.ResponseBodyError && ['server_error', 'temporarily_unavailable'].includes(error.error))
        throw new GuardError('PROVIDER_UNAVAILABLE');
    if (error instanceof oidc.ClientError && error.cause instanceof Response && error.cause.status >= 500)
        throw new GuardError('PROVIDER_UNAVAILABLE');
    throw new GuardError('UNAUTHENTICATED', 'invalid_claims');
}
type Login = {
    state: string;
    nonce: string;
    verifier: string;
};
export class GoogleOidc {
    constructor(private readonly config: AuthConfig, private readonly transport: typeof fetch = fetch) { }
    private async configuration() {
        const bounded: oidc.CustomFetch = (input, init) => this.transport(input, { ...init, body: init.body as RequestInit['body'], signal: AbortSignal.any([...(init.signal ? [init.signal] : []), AbortSignal.timeout(10000)]) });
        const config = await oidc.discovery(new URL('https://accounts.google.com'), this.config.clientId, this.config.clientSecret, undefined, { timeout: 10, [oidc.customFetch]: bounded });
        config.timeout = 10;
        config[oidc.customFetch] = bounded;
        // Code-flow TLS alone is not signature validation. Explicitly verify ID-token JWS.
        oidc.enableNonRepudiationChecks(config);
        return config;
    }
    async authorization(login: Login) { const config = await this.configuration(); return oidc.buildAuthorizationUrl(config, { redirect_uri: this.config.origin + '/api/admin/auth/callback', scope: 'openid email', response_type: 'code', state: login.state, nonce: login.nonce, code_challenge: await oidc.calculatePKCECodeChallenge(login.verifier), code_challenge_method: 'S256', hd: 'pelicancove.org' }); }
    async callback(url: URL, login: Login) { try {
        const config = await this.configuration();
        const tokens = await oidc.authorizationCodeGrant(config, url, { pkceCodeVerifier: login.verifier, expectedState: login.state, expectedNonce: login.nonce, idTokenExpected: true });
        const claims = tokens.claims();
        if (!claims)
            throw new Error('UNAUTHENTICATED');
        return validateWorkspaceClaims(claims, this.config.clientId, login.nonce);
    }
    catch (error) {
        return providerError(error);
    } }
}
