# Debugging: Reviews Stuck in PENDING Status

If reviews are being created but NOT being processed, use this guide to diagnose the issue.

---

## Problem

Reviews are created when webhooks fire, but they stay in `PENDING` status and never complete.

## Root Cause

**The most common cause: Missing or invalid `ANTHROPIC_API_KEY`**

When the worker tries to call Claude, it fails silently (before your recent run):

```
Error: Could not resolve authentication method. 
Expected either apiKey or authToken to be set.
```

---

## Debugging Steps

### Step 1: Check Review Status in Database

```bash
PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai << 'SQL'
SELECT id, status, error, "createdAt", "completedAt" 
FROM reviews 
ORDER BY "createdAt" DESC 
LIMIT 5;
SQL
```

**What to look for:**
- `status = 'PENDING'` → Job hasn't been picked up by worker
- `status = 'IN_PROGRESS'` → Worker is processing (should complete soon)
- `status = 'COMPLETED'` → Success!
- `status = 'FAILED'` with error → Worker tried but failed (see error message)

### Step 2: Check If Worker Is Running

```bash
ps aux | grep "node.*main.js" | grep -v grep
```

**Expected output:**
```
utkarsh  22250  ... node /Users/utkarsh/.../apps/worker/dist/main.js
```

**If NOT running:**
```bash
cd /Users/utkarsh/Desktop/CodeLensAI/apps/worker
REDIS_URL=redis://localhost:6379 node dist/main.js &
```

### Step 3: Check Redis Queue

```bash
docker compose exec redis redis-cli keys "*review*"
docker compose exec redis redis-cli LLEN bull:review:wait
```

**Expected:**
- Should see keys like `bull:review:wait`, `bull:review:meta`
- `LLEN` should show how many jobs are waiting

**If 0 jobs:**
- Either all jobs have been processed
- Or jobs failed and were removed from queue

### Step 4: Check Environment Variables

**Most critical: `ANTHROPIC_API_KEY` must be set**

```bash
grep ANTHROPIC_API_KEY apps/api/.env
```

**If empty or missing:**
```bash
# Get your key from https://console.anthropic.com/account/keys
# Then add to apps/api/.env:
ANTHROPIC_API_KEY=sk-ant-v7-your-actual-key-here
```

**The worker needs this to call Claude API.**

### Step 5: Check Redis Connection

```bash
REDIS_URL=redis://localhost:6379 node -e "
const { Worker } = require('bullmq');
const w = new Worker('review', () => {}, { 
  connection: { url: process.env.REDIS_URL } 
});
w.on('ready', () => { 
  console.log('✓ Connected to Redis'); 
  process.exit(0); 
});
w.on('error', (e) => { 
  console.error('✗ Redis error:', e.message); 
  process.exit(1); 
});
"
```

### Step 6: Check Docker Health

```bash
docker compose ps
```

Both `postgres` and `redis` should show `(healthy)`.

**If not:**
```bash
docker compose down
docker compose up -d
sleep 5
docker compose ps
```

### Step 7: Start Worker in Foreground (Debug Mode)

This shows exactly what the worker is doing:

```bash
cd /Users/utkarsh/Desktop/CodeLensAI/apps/worker
REDIS_URL=redis://localhost:6379 \
ANTHROPIC_API_KEY=sk-ant-v7-your-key \
node dist/main.js
```

**You should see:**
```
Worker listening on queue "review"
[Maybe after 30 seconds, when a job arrives:]
Processing review cmtd5odl10005sywzjjbh7zvk for owner/repo#1
Calling Claude API...
Claude response: [snippet]
Parsed 6 findings
✓ Review cmtd5odl10005sywzjjbh7zvk completed with 6 finding(s)
```

---

## Common Issues & Fixes

### Issue 1: "Worker listening" but no jobs process

**Cause:** No jobs in queue, or jobs already failed.

**Fix:** 
```bash
# Reset failed reviews to PENDING so worker retries them
PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai << 'SQL'
UPDATE reviews SET status = 'PENDING', error = NULL 
WHERE status = 'FAILED';
SQL

# Then restart worker
cd apps/worker
node dist/main.js
```

### Issue 2: "Could not resolve authentication method"

**Cause:** `ANTHROPIC_API_KEY` is empty or missing.

**Fix:**
```bash
# 1. Get key from https://console.anthropic.com/account/keys
# 2. Edit apps/api/.env and set:
#    ANTHROPIC_API_KEY=sk-ant-v7-...

# 3. Kill old worker
pkill -f "node.*main.js"

# 4. Restart worker with correct key
ANTHROPIC_API_KEY=sk-ant-v7-... node apps/worker/dist/main.js
```

### Issue 3: "Redis connection refused"

**Cause:** Redis isn't running or `REDIS_URL` is wrong.

**Fix:**
```bash
# Check Redis is healthy
docker compose ps redis

# If not running:
docker compose up -d redis

# Check connection string
echo $REDIS_URL  # Should be redis://localhost:6379
```

### Issue 4: Worker crashes immediately

**Cause:** Missing dependencies or code error.

**Fix:**
```bash
# Rebuild worker
cd apps/worker
pnpm build  # Recompile TypeScript
node dist/main.js  # Run again
```

### Issue 5: Prisma error "PrismaClientRustPanicError"

**Cause:** Database connection issue or corrupted data.

**Fix:**
```bash
# Clear Prisma cache
cd apps/api
rm -rf node_modules/.prisma
pnpm prisma generate

# Restart worker
cd ../..
node apps/worker/dist/main.js
```

---

## Quick Diagnostic Script

Run this to check everything at once:

```bash
#!/bin/bash

echo "=== Diagnostic Check ==="
echo ""
echo "1. Docker:"
docker compose ps | tail -3

echo ""
echo "2. Reviews in DB:"
PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai \
  -c "SELECT status, COUNT(*) FROM reviews GROUP BY status;"

echo ""
echo "3. API Key:"
if grep -q "^ANTHROPIC_API_KEY=sk-" apps/api/.env; then
  echo "✓ API key is set"
else
  echo "✗ API key is MISSING or EMPTY"
fi

echo ""
echo "4. Worker:"
if ps aux | grep -q "node.*main.js" | grep -v grep; then
  echo "✓ Worker is running"
else
  echo "✗ Worker is NOT running"
fi

echo ""
echo "5. Redis:"
docker compose exec redis redis-cli ping 2>/dev/null && echo "✓ Redis OK" || echo "✗ Redis failed"
```

---

## The Complete Fix (If Nothing Works)

```bash
# 1. Kill all services
pkill -f "node.*main.js"
pkill -f "pnpm dev"
docker compose down

# 2. Start fresh
docker compose up -d
sleep 3

# 3. Update .env with your API key
nano apps/api/.env
# Set: ANTHROPIC_API_KEY=sk-ant-v7-...

# 4. Reset reviews to PENDING
PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai << 'SQL'
UPDATE reviews SET status = 'PENDING', error = NULL, "startedAt" = NULL, "completedAt" = NULL;
SQL

# 5. Start worker
cd /Users/utkarsh/Desktop/CodeLensAI/apps/worker
node dist/main.js

# 6. In another terminal, start API
cd /Users/utkarsh/Desktop/CodeLensAI
pnpm dev
```

---

## How to Verify It Works

Once you've fixed the issue:

1. **Open PR** on GitHub or create a test scenario
2. **Monitor worker logs** — you should see `Processing review...` messages
3. **Check database:**
   ```bash
   PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai \
     -c "SELECT status, summary FROM reviews ORDER BY createdAt DESC LIMIT 1;"
   ```
   Should show `COMPLETED` with a summary like `"Found 6 issues"`

4. **Check findings:**
   ```bash
   PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai \
     -c "SELECT severity, title FROM findings ORDER BY createdAt DESC LIMIT 5;"
   ```

---

## Still Stuck?

If you've tried all this and it's still not working:

1. **Collect logs:**
   ```bash
   # API logs
   tail -100 /tmp/api.log > /tmp/debug-api.log
   
   # Worker logs
   node apps/worker/dist/main.js 2>&1 | tee /tmp/debug-worker.log &
   sleep 10
   kill %1
   ```

2. **Check specific error:**
   ```bash
   PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai \
     -c "SELECT error FROM reviews WHERE error IS NOT NULL LIMIT 1;"
   ```

3. **Share the error message** — it will tell you exactly what's wrong.

---

## Reference

- **API Key:** https://console.anthropic.com/account/keys
- **Redis Status:** `docker compose exec redis redis-cli INFO`
- **Database Status:** `PGPASSWORD=codelens_dev psql -h localhost -U codelens -d codelens_ai -c "SELECT version();"`
