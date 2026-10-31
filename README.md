# FarmEasy 2.0 🌾

A professional, offline-tolerant **tomato leaf disease detection** app for farmers.
**No accounts, no sign-in** — a farmer opens the app, scans an image, and gets a result.

```
mobile (Expo + RN + TS)  →  ml-service (FastAPI + PyTorch)  →  Supabase content DB
     scan a leaf               validate → classify                published disease
                               → verify symptoms (rules, no AI)   info + tips only
```

- **Detection** — MobileNetV2 TorchScript checkpoint, OCR-free real inference on CPU.
- **Validation-first** — HSV plant filter + CLIP zero-shot leaf/crop checks gate the
  classifier; the model **never** runs on an unvalidated image (enforced server-side).
- **Symptom verification** — deterministic rule engine (NO LLM/AI): up to 3 questions,
  one at a time, reconciled against the model's top-3 candidates.
- **Content** — disease info / tips live in Supabase (`PostgreSQL`) and are read
  anonymously; a reviewed bundled pack keeps the app useful offline.
- **History** — stored **only on the device** (SQLite + app-private photos).

---

## Repository layout

| Path | Purpose |
|---|---|
| `mobile/` | Expo Router app (10 tomato classes, 4-step scan flow, 3 tabs) |
| `ml-service/` | FastAPI service: validation, inference, deterministic symptom engine |
| `supabase/` | Ordered SQL migrations (002 … 007) — content DB only |
| `docs/` | Supabase setup + content-entry guides |

**Current disease classes** — `early-blight`, `late-blight`, `bacterial-spot`,
`leaf-mold`, `septoria-leaf-spot`, `spider-mites`, `target-spot`,
`yellow-leaf-curl-virus`, `mosaic-virus`, `healthy`.

---

## Quick Start

### 1. ML Service (Python 3.10+)

```bash
cd ml-service
python -m venv venv
.\venv\Scripts\activate            # Windows  (source venv/bin/activate on POSIX)
pip install -r requirements.txt
copy .env.example .env             # and fill values

# REQUIRED: place the supplied checkpoint at:
#   ml-service/app/models/Tomato/tomato_model.pt        (TorchScript, 10 classes)
#   ml-service/app/models/Tomato/tomato_classes.json    (class-name list)
# `models/` and `*.pt` are gitignored — never commit weights.

uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Run tests:

```bash
.\venv\Scripts\python.exe -m pytest tests/ -x -q
```

### 2. Mobile App (Node 18+, SDK 54)

```bash
cd mobile
npm install
copy .env.example .env             # EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY / EXPO_PUBLIC_ML_API_URL
npx expo start
```

Use your LAN IP in `EXPO_PUBLIC_ML_API_URL` for physical devices
(e.g. `http://192.168.1.10:8000`). Run `npx tsc --noEmit` for type checks.

### 3. Supabase (Content Database)

**Two paths, pick the one matching your project:**

- **Option A — your DB only contains legacy v1 tables** (profiles / crops /
  analyses / old users): run the single
  **`supabase/FRESH_INSTALL_content_clean_slate.sql`** in the SQL editor.
  It drops the legacy tables (owner-approved cleanup), creates the final content
  schema, seeds 10 diseases + 31 symptom questions + 93 rules + 4 tips, and sets
  read-only anon policies. Safe to re-run.
- **Option B — content migrations were already applied**: run
  `supabase/007_content_schema_hardening.sql` (additive hardening) and optionally
  re-resume the older files:

  ```
  supabase/003_disease_knowledge.sql     → disease_info + questions/rules (IF NOT EXISTS)
  supabase/004_symptom_questions.sql     → more symptom seed content
  supabase/005_cultivation_tips.sql      → home-screen tips
  supabase/006_public_read_policies.sql  → anon SELECT policies on content tables
  supabase/007_content_schema_hardening.sql → review_status / is_active / source_url / unique_key
  ```

Then insert credentials into the `.env` files (see `docs/supabase-setup.md`), and
maintain content through the Supabase dashboard (see `docs/content-entry-guide.md`).

---

## The Scan Pipeline (spec §3 — enforced server-side)

1. **Basic checks** — upload size/content-type, decode, min/max dimensions.
2. **Leaf validation** — HSV plant-pixel filter, then CLIP zero-shot leaf check.
3. **Crop validation** — CLIP tomato-vs-other-crops zero-shot check.
4. **Prediction** — TorchScript MobileNetV2; OOD gates: entropy ≤ 1.5, max-logit ≥ 4.0,
   confidence floor 0.62 (fails closed, never invents a diagnosis).
5. **Symptom verification** — deterministic rules on the model's top-3 candidates;
   verdicts `CONFIRMED / SUPPORTED / INCONCLUSIVE / CONFLICTING`; evidence is reported
   **separately** from the model score (never merged).
6. **Content results** — published disease info from Supabase; missing/unpublished
   content shows an explicit *"information unavailable"* state — nothing is invented.

Confidence bands: `high ≥ 0.85` · `medium ≥ 0.75` · `low ≥ 0.62` (with uncertainty
advice) · `< 0.62` → hard reject with actionable guidance.

## API

| Endpoint | Purpose |
|---|---|
| `POST /predict/tomato` | validate + classify an uploaded leaf image |
| `GET  /symptoms/{slug}` | symptom questions for one disease |
| `POST /symptoms/questions` | deterministic top-3 candidate question selection (max 3) |
| `POST /symptoms/verify` | rule-based evidence assessment (no AI) |
| `GET  /health` | model + validator + content source status |

Rate-limited (per-IP, `/predict` + `/symptoms`); uploads capped at 10 MB.
**No authentication exists** — the service exposes no user data and Supabase grants
anon **read-only** access to published content tables.

## Design System

`#286747` botanical green · `#F7F8F5` background · `#FFFFFF` surfaces ·
`#202720 / #68736A` text · `#E3E7E1` borders · 8-pt spacing grid · 180–250 ms
transitions · no neon/glassmorphism/heavy shadows. Amber/red reserved for genuine
warnings and errors. Tokens live in `mobile/constants/theme.ts`.

## Security notes

- FarmEasy **removed authentication entirely** (product decision); legacy
  `profiles`/`analyses` tables and the storage bucket remain in the DB but unused
  code paths were deleted from the app and service.
- Only the public anon key ships in the app; RLS restricts it to `SELECT` on
  published content rows.
- Image validation **fails closed**: if the CLIP validator is unavailable, uploads
  are rejected with a clear message rather than silently classified.

## Handover notes

- `changes.md` is the living handoff document (what shipped, what's pending).
- Model assets are gitignored: new machines must copy the checkpoint in
  (path above). Every other dependency comes from `requirements.txt` / `npm`.
- `.env.example` files document every variable in both apps.
- Known non-blocking item: `npm audit` reports advisories inside the upstream
  React Native/Expo dependency tree — review when Expo ships patched releases.
