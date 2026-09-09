# Claude API Setup - Quick Start (Embeddings)

Get embeddings working in 5 minutes using your existing Claude API key.

## Step 1: Get API Key (1 minute)

You already have `ANTHROPIC_API_KEY` in `.env` — it's used for both PR reviews AND embeddings! ✅

If you need to create a new key or update it:

1. **Go to** https://console.anthropic.com/account/keys
2. **Create new key** if needed
3. **Copy the key**: `sk-ant-xxxxx...`

## Step 2: Update .env (1 minute)

Open `apps/api/.env`:

```bash
# Already set up! Just verify it's there:
ANTHROPIC_API_KEY="sk-ant-YOUR_KEY_HERE"

# Same key used for:
# - PR review generation ✅
# - Vector embeddings ✅
```

Done! No need to add anything new. ✅

## Step 3: Enable pgvector in PostgreSQL (1 minute)

Connect to your database:

```bash
psql -U postgres -d codelens_ai -h localhost
```

Run:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

## Step 4: Create Vector Index (1 minute)

In the same psql session:

```sql
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding 
ON document_chunks 
USING hnsw (embedding vector_cosine_ops);
```

## Step 5: Restart & Test

```bash
# Restart your API server
cd apps/api
pnpm dev
```

Done! 🎉

## Cost

Using Claude 3.5 Sonnet (same model as PR reviews):

- **Per repository** (200 files, 10 chunks = 2000 chunks): **~$0.001–0.002**
- **Per month** (10 re-ingestions): **~$0.01–0.02**
- **Yearly**: **~$0.12–0.24**

**Amortized cost**: Since you're already paying for Claude for PR reviews, embedding cost is negligible (~5-10% overhead). ✅

Essentially free when consolidated! 💰

## How to Use

After ingestion completes:

```typescript
const result = await embedder.embedRepository(repositoryId);
console.log(result); // { embedded: 2000, skipped: 0, documents: 200 }
```

Or search for similar code:

```bash
curl -X POST http://localhost:8080/api/search/similar \
  -H "Content-Type: application/json" \
  -d '{
    "query": "token validation",
    "repositoryId": "repo_xyz",
    "topK": 5
  }'
```

## Troubleshooting

**Key not working?**
- Go to https://console.anthropic.com/account/keys
- Check if key is valid
- Generate a new key if needed
- Verify `ANTHROPIC_API_KEY` is set in `.env`

**pgvector not found?**
- PostgreSQL version must be 12+
- Install pgvector: `CREATE EXTENSION IF NOT EXISTS vector;`
- Check it worked: `SELECT * FROM pg_extension WHERE extname = 'vector';`

**Embedding fails?**
- Check API key in `.env` is valid
- Check Anthropic API status: https://status.anthropic.com
- Check logs: `cd apps/api && pnpm dev` shows embedding errors
- Verify network connectivity to `api.anthropic.com`

## More Details

See `EMBEDDING_SETUP.md` for comprehensive setup guide including:
- Full integration with ingestion flow
- Building vector search API
- Advanced troubleshooting
- Performance optimization
