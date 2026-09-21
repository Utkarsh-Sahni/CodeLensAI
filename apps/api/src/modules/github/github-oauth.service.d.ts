import { ConfigService } from '@nestjs/config';
export interface GitHubTokenResponse {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
}
export interface GitHubProfile {
    id: number;
    login: string;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
}
export declare class GitHubOAuthService {
    private readonly config;
    constructor(config: ConfigService);
    /** Builds the GitHub consent URL the browser is redirected to. */
    buildAuthorizeUrl(state: string): string;
    /** Exchanges the one-time code from the callback for an access token. */
    exchangeCodeForToken(code: string): Promise<GitHubTokenResponse>;
    fetchProfile(accessToken: string): Promise<GitHubProfile>;
    /**
     * A GitHub profile's `email` is null when the user hides it, so fall back to
     * the verified primary address from the emails endpoint.
     */
    fetchPrimaryEmail(accessToken: string): Promise<string | null>;
    private apiHeaders;
}
//# sourceMappingURL=github-oauth.service.d.ts.map