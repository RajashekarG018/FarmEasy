# Supabase Setup Guide (FarmEasy 2.0)

FarmEasy uses Supabase **only as a content database**. There are no users, no
authentication and no row writes from the app — just published content read with
the public anon key.

## 1. Create the project

1. Create a project at [supabase.com](https://supabase.com) (any region near your deployment).
2. Note the **Project URL** and **anon public key** (Settings → API).

## 2. Run the SQL (pick ONE path)

**Option A — your project only has the legacy v1 tables** (profiles / crops /
analyses, from the original auth-based app): run

```
supabase/FRESH_INSTALL_content_clean_slate.sql
```

once in the SQL Editor. It **drops the legacy tables** (approved cleanup of
disposable v1 data), rebuilds the content tables in their final shape, seeds all
content, and creates the anon read-only policies. It ends with a verification
query — expect **10 diseases / 31 questions / 93 rules / 4 tips**.

**Option B — content tables already exist** (you previously ran 003–006): run

```
supabase/007_content_schema_hardening.sql
```

(additive: `review_status`, `is_active`, `source_url`, `unique_key`,
rule `explanation` + backfills). If a table named there is missing, fall back to
Option A.

Afterwards delete leftover **auth users** via Dashboard → Authentication → Users
(optional — purely cosmetic), and the old `crop-images` storage bucket via
Dashboard → Storage (optional).

## 3. Wire up the apps

**`mobile/.env`**

```
EXPO_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
EXPO_PUBLIC_ML_API_URL=http://<your-lan-ip>:8000
```

**`ml-service/.env`**

```
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_ANON_KEY=<anon key>
MAX_UPLOAD_SIZE=10485760
RATE_LIMIT_PER_MINUTE=90
```

The ML service fetches symptom questions/rules from Supabase with a short in-memory
cache (5 min TTL). If Supabase is unreachable or the variables are empty, the
service falls back to the **bundled pack inside `app/services/symptom_engine.py`**
and `/health` reports `symptom_content_source: "bundled"`.

## 4. What NOT to do

- Never distribute the service key or enable Supabase auth for this app.
- Never grant anon write access; content edits happen via the Dashboard, not the app.
- The legacy `profiles` / `analyses` tables and the old signup trigger are
  **removed by the clean-slate script** (owner-approved cleanup of v1 data).
  Only relevant if you later skip Option A — they stay unused until removed.
