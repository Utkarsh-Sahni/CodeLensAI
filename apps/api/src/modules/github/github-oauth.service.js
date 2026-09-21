var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __setFunctionName = (this && this.__setFunctionName) || function (f, name, prefix) {
    if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
    return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};
import { Injectable, UnauthorizedException } from '@nestjs/common';
let GitHubOAuthService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var GitHubOAuthService = _classThis = class {
        constructor(config) {
            this.config = config;
        }
        /** Builds the GitHub consent URL the browser is redirected to. */
        buildAuthorizeUrl(state) {
            const params = new URLSearchParams({
                client_id: this.config.get('github.clientId'),
                redirect_uri: this.config.get('github.callbackUrl'),
                scope: this.config.get('github.scope'),
                state,
                allow_signup: 'true',
            });
            return `https://github.com/login/oauth/authorize?${params.toString()}`;
        }
        /** Exchanges the one-time code from the callback for an access token. */
        async exchangeCodeForToken(code) {
            const response = await fetch('https://github.com/login/oauth/access_token', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    client_id: this.config.get('github.clientId'),
                    client_secret: this.config.get('github.clientSecret'),
                    code,
                    redirect_uri: this.config.get('github.callbackUrl'),
                }),
            });
            if (!response.ok) {
                throw new UnauthorizedException('Failed to exchange GitHub OAuth code');
            }
            // GitHub returns HTTP 200 with an `error` field on failure.
            const data = (await response.json());
            if (data.error || !data.access_token) {
                throw new UnauthorizedException(data.error_description ?? 'GitHub denied the OAuth code exchange');
            }
            return data;
        }
        async fetchProfile(accessToken) {
            const response = await fetch('https://api.github.com/user', {
                headers: this.apiHeaders(accessToken),
            });
            if (!response.ok) {
                throw new UnauthorizedException('Failed to fetch GitHub profile');
            }
            return (await response.json());
        }
        /**
         * A GitHub profile's `email` is null when the user hides it, so fall back to
         * the verified primary address from the emails endpoint.
         */
        async fetchPrimaryEmail(accessToken) {
            const response = await fetch('https://api.github.com/user/emails', {
                headers: this.apiHeaders(accessToken),
            });
            if (!response.ok) {
                return null;
            }
            const emails = (await response.json());
            const primary = emails.find((e) => e.primary && e.verified);
            return primary?.email ?? emails.find((e) => e.verified)?.email ?? null;
        }
        apiHeaders(accessToken) {
            return {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': 'CodeLensAI',
            };
        }
    };
    __setFunctionName(_classThis, "GitHubOAuthService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        GitHubOAuthService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return GitHubOAuthService = _classThis;
})();
export { GitHubOAuthService };
//# sourceMappingURL=github-oauth.service.js.map