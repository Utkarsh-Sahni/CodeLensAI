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
import { BadGatewayException, ForbiddenException, Injectable, Logger, NotFoundException, } from '@nestjs/common';
/**
 * Thin wrapper over the GitHub REST API. Every method takes an already-decrypted
 * access token; this service never touches the database or the crypto layer.
 */
let GitHubApiService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var GitHubApiService = _classThis = class {
        constructor() {
            this.logger = new Logger(GitHubApiService.name);
        }
        /** Lists every repo the user can see, following pagination. */
        async listRepositories(token) {
            const repos = [];
            const perPage = 100;
            // Hard cap at 10 pages (1000 repos) so a huge account cannot hang a request.
            for (let page = 1; page <= 10; page++) {
                const batch = await this.request(token, `/user/repos?per_page=${perPage}&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`);
                repos.push(...batch);
                if (batch.length < perPage)
                    break;
            }
            return repos;
        }
        async getRepository(token, owner, repo) {
            return this.request(token, `/repos/${owner}/${repo}`);
        }
        async getPullRequest(token, owner, repo, number) {
            return this.request(token, `/repos/${owner}/${repo}/pulls/${number}`);
        }
        /**
         * Fetches the PR diff as unified text. Used to build the review prompt.
         * Capped because Claude has a context limit and huge diffs are rarely useful.
         */
        async getPullRequestDiff(token, owner, repo, number, maxBytes = 400000) {
            const response = await fetch(`${GitHubApiService.BASE}/repos/${owner}/${repo}/pulls/${number}`, {
                headers: {
                    ...this.headers(token),
                    // This media type makes GitHub return the raw unified diff.
                    Accept: 'application/vnd.github.v3.diff',
                },
            });
            if (!response.ok) {
                this.throwForStatus(response.status, `diff for ${owner}/${repo}#${number}`);
            }
            const diff = await response.text();
            if (diff.length > maxBytes) {
                return { diff: diff.slice(0, maxBytes), truncated: true };
            }
            return { diff, truncated: false };
        }
        // -- Webhooks -------------------------------------------------------------
        async listHooks(token, owner, repo) {
            return this.request(token, `/repos/${owner}/${repo}/hooks`);
        }
        /**
         * Registers a pull_request webhook, or returns the existing one if a hook
         * for this callback URL is already present. Idempotent, so reconnecting a
         * repo does not pile up duplicate hooks.
         */
        async ensureWebhook(token, owner, repo, callbackUrl, secret) {
            const existing = await this.listHooks(token, owner, repo);
            const match = existing.find((h) => h.config?.url === callbackUrl);
            if (match) {
                this.logger.log(`Reusing webhook ${match.id} on ${owner}/${repo}`);
                return match.id;
            }
            const created = await this.request(token, `/repos/${owner}/${repo}/hooks`, {
                method: 'POST',
                body: JSON.stringify({
                    name: 'web',
                    active: true,
                    events: ['pull_request'],
                    config: {
                        url: callbackUrl,
                        content_type: 'json',
                        secret,
                        insecure_ssl: '0',
                    },
                }),
            });
            this.logger.log(`Created webhook ${created.id} on ${owner}/${repo}`);
            return created.id;
        }
        /** Removes a webhook. Treats an already-deleted hook as success. */
        async deleteWebhook(token, owner, repo, hookId) {
            const response = await fetch(`${GitHubApiService.BASE}/repos/${owner}/${repo}/hooks/${hookId}`, { method: 'DELETE', headers: this.headers(token) });
            // 404 means someone removed it on GitHub already — nothing to do.
            if (!response.ok && response.status !== 404) {
                this.throwForStatus(response.status, `webhook ${hookId}`);
            }
        }
        // -- internals ------------------------------------------------------------
        headers(token) {
            return {
                Authorization: `Bearer ${token}`,
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': 'CodeLensAI',
                'Content-Type': 'application/json',
            };
        }
        async request(token, path, init = {}) {
            const response = await fetch(`${GitHubApiService.BASE}${path}`, {
                ...init,
                headers: { ...this.headers(token), ...(init.headers ?? {}) },
            });
            if (!response.ok) {
                let detail = '';
                try {
                    detail = (await response.json()).message ?? '';
                }
                catch {
                    // Non-JSON error body; the status alone is enough.
                }
                this.throwForStatus(response.status, `${path}${detail ? `: ${detail}` : ''}`);
            }
            if (response.status === 204)
                return undefined;
            return (await response.json());
        }
        async postPullRequestComment(token, owner, repo, prNumber, body) {
            const response = await fetch(`${GitHubApiService.BASE}/repos/${owner}/${repo}/issues/${prNumber}/comments`, {
                method: 'POST',
                headers: this.headers(token),
                body: JSON.stringify({ body }),
            });
            if (!response.ok) {
                this.throwForStatus(response.status, `post comment on ${owner}/${repo}#${prNumber}`);
            }
            return (await response.json());
        }
        throwForStatus(status, context) {
            if (status === 404) {
                throw new NotFoundException(`GitHub resource not found — ${context}`);
            }
            if (status === 401 || status === 403) {
                throw new ForbiddenException(`GitHub denied the request — ${context}. Your authorization may have been revoked, or you lack admin access.`);
            }
            this.logger.error(`GitHub API ${status} — ${context}`);
            throw new BadGatewayException(`GitHub API returned ${status} — ${context}`);
        }
        async getRepositoryTree(token, owner, repo, ref = 'HEAD', recursive = true) {
            const path = `/repos/${owner}/${repo}/git/trees/${ref}?recursive=${recursive ? 1 : 0}`;
            const tree = await this.request(token, path);
            if (tree.truncated) {
                this.logger.warn(`Repository tree for ${owner}/${repo} was truncated (>10,000 items). ` +
                    `Only fetching first batch. Consider using a git clone for large repos.`);
            }
            return tree.tree.filter((item) => item.type === 'blob');
        }
        async getFileContent(token, owner, repo, path, ref = 'HEAD') {
            const response = await fetch(`${GitHubApiService.BASE}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${ref}`, {
                headers: {
                    ...this.headers(token),
                    Accept: 'application/vnd.github.raw',
                },
            });
            if (!response.ok) {
                if (response.status === 404) {
                    this.logger.debug(`File not found: ${owner}/${repo}/${path}`);
                    return null;
                }
                this.throwForStatus(response.status, `file content ${owner}/${repo}/${path}`);
            }
            return response.text();
        }
        async getFiles(token, owner, repo) {
            const response = await fetch(`${GitHubApiService.BASE}/repos/${owner}/${repo}/contents`, {
                headers: this.headers(token),
            });
            if (!response.ok) {
                this.throwForStatus(response.status, `get files for ${owner}/${repo}`);
            }
            return (await response.json());
        }
    };
    __setFunctionName(_classThis, "GitHubApiService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        GitHubApiService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
    })();
    _classThis.BASE = 'https://api.github.com';
    (() => {
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return GitHubApiService = _classThis;
})();
export { GitHubApiService };
//# sourceMappingURL=github-api.service.js.map