# Migrating Render: 3 services → 1 combined service

You currently run `api`, `worker`, and `web` as three separate Render
services. This migrates to a single Web Service built from the root
[`Dockerfile`](../Dockerfile), which runs all three processes behind nginx
on one port (see that file's top comment for how routing works). Same
Postgres, same Redis, same secrets — only the service topology and a
handful of URL-shaped env vars change.

Do this as a **new, 4th service** first, verify it, then delete the old 3.
Don't edit the old services in place.

---

## 1. Push the new files

```bash
git add Dockerfile infrastructure render.yaml docs/RENDER_MIGRATION_SINGLE_SERVICE.md
git commit -m "feat: combine api/worker/web into a single container for Render"
git push
```

## 2. Create the new Web Service in Render

- **New → Web Service** → connect this repo/branch
- **Runtime:** Docker
- **Dockerfile Path:** `./Dockerfile`
- **Docker Build Context Directory:** `.`
- **Health Check Path:** `/health`
- **Plan:** same tier as your current `api` service (or whatever fits combined CPU/RAM of all three)

## 3. Env vars — copy unchanged from your existing `api` service

Open your current `api` service's **Environment** tab and copy these values verbatim into the new service. Nothing about these changes.

| Key | Where to get it |
|---|---|
| `DATABASE_URL` | copy from existing `api` service |
| `DIRECT_URL` | copy from existing `api` service |
| `REDIS_URL` | copy from existing `api` service |
| `SESSION_SECRET` | copy from existing `api` service |
| `TOKEN_ENCRYPTION_KEY` | copy from existing `api` service |
| `GITHUB_CLIENT_ID` | copy from existing `api` service |
| `GITHUB_CLIENT_SECRET` | copy from existing `api` service |
| `ANTHROPIC_API_KEY` | copy from existing `api` service |
| `VOYAGE_API_KEY` | copy from existing `api` service |

> ⚠️ `SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY` **must** be the exact same values as before — changing them invalidates every existing session cookie and makes previously-encrypted GitHub tokens undecryptable.

## 4. Env vars — new/changed values (fill in after creating the service, once you know its hostname)

Render shows the new service's hostname right after first creation, e.g. `codelensai-xxxx.onrender.com`. Use that for every `<new-host>` below.

| Key | Old value (on separate services) | New value | Why |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | was your `api` service's public URL (set at build time on the `web` service) | **leave unset / empty** | Web now calls the API same-origin via nginx; no cross-origin URL needed |
| `WEB_URL` | your `web` service's URL | `https://<new-host>` | used for CORS + post-login redirect target |
| `PUBLIC_URL` | your `api` service's URL | `https://<new-host>` | publicly reachable base URL, used to build the webhook callback |
| `API_INTERNAL_URL` | `http://<api-service-internal-host>:8080` or similar | `http://127.0.0.1:8080` | API is now on localhost inside the same container |
| `GITHUB_CALLBACK_URL` | `https://<old-api-host>/auth/github/callback` | `https://<new-host>/auth/github/callback` | must match what you set in the GitHub OAuth App (step 5) |
| `PORT` | n/a | **do not set** | Render injects this at runtime; the container reads it dynamically |
| `NODE_ENV` | `production` | `production` | unchanged, just confirm it's set |

## 5. Update the GitHub OAuth App

GitHub → Settings → Developer settings → OAuth Apps → your app:

| Field | New value |
|---|---|
| Homepage URL | `https://<new-host>` |
| Authorization callback URL | `https://<new-host>/auth/github/callback` |

## 6. Deploy and verify

Trigger the deploy (push already did, or click **Manual Deploy**). Build takes ~3–5 min (it compiles all three apps in one image).

```bash
curl https://<new-host>/health
```

Then manually:
- Log in via GitHub on `https://<new-host>`
- Confirm your existing connected repos still show up (same DB)
- Open a PR on a connected repo, confirm a review comes back
- Check the service logs in Render — you should see interleaved `api`, `worker`, `web`, and `nginx` log lines (all prefixed by process name)

## 7. Cut over

Once verified:
- If you have a custom domain, repoint its DNS/Render domain mapping from the old `web` service to the new combined service
- Delete (or suspend) the old `api`, `worker`, and `web` services

## 8. Rollback plan

If something's wrong, the old 3 services are untouched and still have their own env vars intact — just leave them running (or un-suspend) and point your domain back, no data was migrated or changed.
