# FarmEasy 2.0 — Technical Change Log & Handover

> Source of truth for agents/maintainers. Last updated: 2026-10-29 (v2.0 auth-removal + redesign release).

## Current architecture (v2.0)

**Authentication has been completely removed.** A farmer opens the app, scans a
tomato leaf, and gets a result — no login, no roles, no accounts.

```
mobile/         Expo SDK 54 · React Native 0.81 · TypeScript · Expo Router
ml-service/     Python · FastAPI · PyTorch (TorchScript MobileNetV2) · CLIP (open_clip)
supabase/       Content-only PostgreSQL (read via anon key, RLS SELECT-only)
```

### Pipeline (enforced backend-side, in `ml-service`)

basic upload checks → HSV plant filter → CLIP leaf check → CLIP tomato-crop check
→ TorchScript inference → OOD gates (entropy / energy / confidence) → rule-based
symptom verification (top-3 candidates, max 3 questions, one at a time, NO AI) →
published Supabase content → results. Deterministic fallbacks everywhere; missing
content shows "information unavailable" — nothing invented.

### Key decisions (approved)

- **D2** History is device-local: `expo-sqlite` + photos copied to
  `FileSystem.documentDirectory/scans` (`mobile/lib/history.ts`).
- **D3** Table stays `disease_info` (spec's `diseases` maps to it).
- **D4** Symptom questions for top-3 candidates: 2 from top + 1 from runner-up
  (documented deterministic selection, backend `symptom_engine.py`).
- **D5** Confidence floor lowered 0.85 → 0.62; bands: high ≥ 0.85, medium ≥ 0.75,
  low ≥ 0.62 (advice attached), < 0.62 hard reject.
- **D6** Bundle reviewed disease-info + tips pack (`mobile/lib/content.ts`);
  symptom questions/rules fall back to the Python pack (`symptom_engine.py`).
- **D7** Legacy `profiles`/`analyses`/trigger/storage bucket left untouched in DB.
- **D8** `ml-service/app/models/Tomato/tomato_model.pt` is the final checkpoint.
- **D9** expo-image-picker kept; **D10** English-only.

## What shipped in this release

### ml-service
- `app/config.py` — auth settings removed; `MAX_UPLOAD_SIZE`, `RATE_LIMIT_PER_MINUTE`,
  anonymous Supabase content config.
- `app/api/predict.py` — all JWT code deleted; 503 on missing checkpoint;
  413/400 handling; validation-first ordering.
- `app/services/inference.py` — lazy loading (import-safe without weights),
  recalibrated bands, structured `top_candidates`.
- `app/services/validation.py` — `ValidationError`, `validate_gate`,
  fail-closed CLIP policy, warmup hook.
- `app/services/symptom_engine.py` — DB-driven (Supabase REST + TTL cache),
  bundled fallback pack, multi-candidate deterministic engine, spec vocabulary
  (`supports/conflicts/neutral`), per-question explanations.
- `app/api/symptoms.py` — `GET /symptoms/{slug}`, `POST /symptoms/questions`,
  `POST /symptoms/verify` (candidates + answers).
- `app/main.py` — per-IP rate-limit middleware, startup warmup, enriched `/health`.
- Tests: **40 passing** (`pytest tests/ -x -q`).
- `.env.example` rewritten (no JWT secret).

### supabase
- `007_content_schema_hardening.sql` — **additive only**: `symptom_questions`
  (`unique_key`, `is_active`, `source_url`, `review_status` + partial indexes),
  `symptom_rules.explanation` (backfilled), `cultivation_tips.review_status/source_url`.
  Applied steps + verification block documented in-file. **Run it manually in the
  dashboard** (never applied remotely from this repo).

### mobile
- Deleted: `(auth)`, `(admin)`, `(shopkeeper)` route groups, `auth-context.tsx`,
  role types, `modal.tsx`, all unused template components/assets, `scripts/`.
- `app/_layout.tsx` — plain Stack, anchor `(tabs)`, no guards.
- `(tabs)`: Home / History / **Profile (new)** — `expo-sqlite` + `expo-file-system`
  history, clear-data control; camera/library kept via expo-image-picker.
- `crop-check.tsx` — rebuilt 4-step flow: Capture → Review → Symptom check
  (one question at a time, progress counter, skip allowed) → Results (verdict
  banner, evidence panel, sources, uncertainty advice, retake suggestion).
- History tab reads local DB with thumbnails; `scan-detail.tsx` shows a saved
  scan with Delete.
- `constants/theme.ts` — full design-system tokens (`#286747` palette, 8-pt grid,
  52-pt buttons, 220 ms restrained motion, dark variant derived).
- `lib/content.ts` — bundled reviewed disease/tips pack + Supabase fetchers.
- `lib/supabase.ts` — sessions disabled, no auth storage.
- `npx tsc --noEmit` — **clean**.
- `package.json` — removed `expo-camera` & `reset-project`; added `expo-sqlite`,
  `expo-file-system` (legacy FileSystem API imported from `expo-file-system/legacy`).

### Docs
- Root `README.md` rewritten (correct model path, no-auth architecture, migration order).
- `docs/supabase-setup.md`, `docs/content-entry-guide.md` (dashboard workflows).
- `LICENSE` (MIT, matches the README badge). `ml-service/README.md` rewritten.

## Outstanding / manual steps

1. **Apply `supabase/FRESH_INSTALL_content_clean_slate.sql`** in the Supabase
   SQL editor (the live project only had legacy v1 tables; owner approved
   dropping them). Expect 10 diseases / 31 questions / 93 rules / 4 tips.
2. Copy both `.env.example` files → `.env` and fill values
   (mobile: Supabase URL/anon key + LAN IP of the ML service).
3. Run `npm install` in `mobile/` on any new machine (node_modules not committed).
4. Ensure the checkpoint sits at `ml-service/app/models/Tomato/tomato_model.pt`
   (+ `tomato_classes.json`) — gitignored by design.
5. `expo start` once to regenerate typed-route definitions (`.expo/types`).
6. Optional/known issues:
   - `npm audit` shows advisories inside the upstream Expo/RN dependency tree
     (not introduced by app code) — review when patched SDK releases land.
   - Legacy DB tables (`profiles`, `analyses`, trigger, storage bucket) remain
     (D7). Removing them later is a separate, explicit decision.
   - CI pipeline and Docker packaging were not part of the approved scope.

## Verification record (this release)

- `ml-service`: `.\venv\Scripts\python.exe -m pytest tests/ -x -q` → **40/40 pass**
- `mobile`: `npx tsc --noEmit` → **clean**
- Backend behavior asserted by tests: classifier never runs on rejected/failed
  validation; noise/synthetic images never fabricate diseases; missing checkpoint
  → 503; candidate selection & verdict thresholds deterministic; engines degrade
  to bundled packs without Supabase.

## Mobile dependency audit hardening (npm) + env var fix

- npm audit: 25 advisories (1 critical / 7 high / 10 moderate / 7 low) -> 14
  (0 critical / 1 high / 3 moderate / 10 low). Steps: npm audit fix (x2, safe
  in-range bumps incl. critical shell-quote), SDK alignment, package.json
  "overrides": { "postcss": "^8.5.32" }.
- SDK drift fixed via `npx expo install --fix`: expo-file-system ~19.0.24,
  expo-sqlite ~16.0.10 (+ its app.json config plugin added automatically),
  expo-image-picker ~17.0.11. `npx expo install --check` now passes.
- image-size@2.0.4 override REFUTED by experiment: Metro consumes v1
  path-string API; v2 buffer-only API breaks the android export. Reverted;
  stays at 1.2.1 (build-time only, HIGH label documented).
- Residual 14 are dev-toolchain packages (Metro/expo CLI/config), none ship
  in the app bundle or run on-device. deepmerge chain has NO fixed release
  published upstream; npm's MAJOR-BREAKING suggestions (expo@51 etc.) are
  resolver noise on SDK 54 - never run `npm audit fix --force` here.
- Gate: full `npx expo export --platform android` bundle PASSES on final
  tree; `npx tsc --noEmit` clean.
- Fixed silent first-run bug found during this: scan screen now accepts BOTH
  EXPO_PUBLIC_ML_API_URL and the EXPO_PUBLIC_ML_SERVICE_URL name present in
  the user's existing mobile/.env (mobile/app/crop-check.tsx).

## Expo SDK 54 -> 58 upgrade (branch: upgrade/expo-58)

- Safety snapshot committed BEFORE upgrade (d8fe58c). Rollback = `git checkout main`.
- Aligned via `npm install expo@^58` + `npx expo install --fix`: expo ~58.0.21,
  react/react-dom 19.3.0, react-native 0.88.1, typescript ~6.0.3,
  reanimated 4.7.1 / worklets 0.13.0, all expo-* unified to 58.x.
- app.json: removed `edgeToEdgeEnabled` + `newArchEnabled` (both removed as
  config keys in SDK 58; behaviors are now default/mandatory).
- Code fixes (types only, zero runtime/behavior change):
  - components/haptic-tab.tsx: type + Pressable now sourced from expo-router's
    own 58-fork (BottomTabBarButtonProps from 'expo-router/tabs',
    PlatformPressable from expo-router/build/react-navigation/elements) -
    @react-navigation/elements types are one specifier behind RN 0.88.
  - components/ui/icon-symbol{,.ios}.tsx: color prop widened to root
    ColorValue (strict RN 0.88); cast at the legacy vector-icons / expo-symbols
    boundaries (ugen proprietary APIs still pre-0.88).
- Verification: npx tsc --noEmit clean; expo install --check OK;
  npx expo export --platform android PASSES (Hermes hbc 3.7MB);
  expo-doctor 20/20. npm audit 14 -> 8; residuals are zod (fix only in zod
  4.x major, expo CLI pins ^3.25) + deepmerge (no upstream fix) — both
  dev-toolchain only.
- DEVICE STEP REQUIRED: update Expo Go app from the store; SDK mismatch will
  otherwise refuse to load. First `npx expo start` regenerates typed routes
  (.expo/types). Use `npx expo start -c` if bundler cache misbehaves.

## expo start web pre-bundle failure (wa-sqlite.wasm) fixed

- Scope: web target was a template leftover; product is mobile-only.
- app.json: removed the "web" block -> expo start no longer pre-bundles the
  router-server static render (render.js / static-tmp error page), which was
  the only step that hit the wasm resolver gap and failed at boot.
- metro.config.js: added with config.resolver.assetExts.push("wasm") so the
  web tree would even resolve expo-sqlite/web/wa-sqlite/wa-sqlite.wasm if the
  web target is ever restored.
- Verified with an isolated dev-server boot on port 8082: clean startup,
  zero bundling attempts, no wasm error. Android/native path unchanged
  (earlier SDK-58 android export already passed).
- /v1/models stub confirmed live after user restarted uvicorn (wa 404 noise
  from local OpenAI-style discovery polling is now a clean 200).

## Upload path: no more RN FormData (SDK 58 blocking bug)

- RN 0.88 throws "Unsupported FormDataPart implementation" for the classic
  { uri, name, type } FormData part -> the scan upload never left the phone;
  the truthful network at 10.32.167.235:8000 was NOT the failing layer.
- mobile/app/crop-check.tsx: prediction upload switched to
  expo-file-system/legacy uploadAsync (MULTIPART, fieldName "file") — native
  multipart, immune to RN FormData shape changes. 400/503/non-2xx handling
  migrated to upload.status / JSON.parse(upload.body). Remaining symptom/
  verify calls stay on fetchWithTimeout (no FormData involved).
- tsc clean; popup now prints ML URL + raw network reason for any future
  connectivity diagnosis.

## Validator instrumentation + offline probe (real-leaf false rejection)

- Symptom: phone scans of real leaves get the "not a leaf" popup; non-leaf test
  images are also correctly rejected (pipeline integrity confirmed).
- Evidence so far: CLIP checkpoint Laion-ViT-B-32 verified TRAINED and healthy
  (text geometry: leaf~green-leaves 0.862, leaf~sports-car 0.705, raw norm 8.5;
  image ordering sensible). Weights cached 577 MB safetensors. The gates
  themselves are sound: HSV 5% / leaf 0.30 / tomato 0.20.
- app/services/validation.py: INFO metrics now logged at every gate (HSV
  plant_ratio, CLIP leaf_prob + top non-leaf label, CLIP tomato_prob + top
  other-crop label) so every rejected upload prints exact numbers to the
  uvicorn console. Tests 40/40 pass.
- NEW ml-service/probe_validation.py: offline probe - runs any photo through
  all three gates and prints every per-label probability. Usage: from
  ml-service, .\venv\Scripts\python.exe probe_validation.py photo1.jpg photo2.jpg
- Next data needed from user: one of (a) console lines after rescan post
  restart, or (b) leaf photos copied into .\test-photos\ for offline probe, or
  (c) exact popup wording (distinguishes HSV vs CLIP-leaf vs CLIP-crop gate).

## ROOT CAUSE FOUND & FIXED: CLIP softmax was missing the logit scale

- The leaf gate rejected EVERY real leaf (probe on 4 real photos:
  leaf_prob 0.27-0.28, flat 12-label distribution).
- Cause: both CLIP gates computed softmax(image @ text_labels) WITHOUT
  CLIP's learned temperature (logit_scale.exp() ~= 100). Without it the
  softmax is x100 too soft: real-leaf cosine gaps (0.31 vs 0.13) collapse
  into near-uniform probabilities (~0.28 sum of 3 leaf labels < 0.30 gate).
  The tomato gate "passed" only because 3-of-9 uniform == 0.33 > 0.20.
- Model weights, preprocessing, tokenizer all verified healthy
  (text geometry leaf-green-leaves 0.862, weights byte-identical to fresh load).
- FIXES in app/services/validation.py:
  1. Both _clip_leaf_probability and _clip_crop_probability now multiply
     cosine logits by model.logit_scale.exp() (the standard CLIP zero-shot
     formulation).
  2. Stage-2 3rd tomato prompt rewritten to name real disease patterns:
     "a tomato plant leaf covered in powdery mildew or spots" - a real
     tomato leaf with powdery mildew previously scored tomato_prob 0.121
     (CLIP matched it to "a potato leaf" 0.849); with the new wording 0.693.
- Root cause was invisible to the earlier test suite because every CLIP
  validation test used synthetic images (flat scores) - all 40 tests passed
  even while every real photo was rejected.
- tests/test_api.py: synthetic-green rejection assertion now also accepts the
  crop-gate message ("appears to be a plant, but does not look like a tomato
  leaf (resembles lawn grass or weed)") - the accurate verdict for
  plant-like synthetics, still HTTP 400.
- VERIFICATION: probe_validation.py on the 4 real test_photos ->
  leaf_prob 1.000 on all, tomato_prob 0.357/0.466/0.977/0.693, 4/4 Overall
  PASS. Full pytest 40/40. Offline prompt A/B: mildew wording istock
  0.121->0.693 (B), leaflets wording insufficient alone (0.176).

## Symptom verification rebuilt + prediction arbitration (no model change)

- User case: Bugwood 5507223 "Septoria on tomato" -> model returns Early_blight
  95.05%, Late_blight 4.94%, ALL others 0.00 (entropy 0.198). Verified the
  inference math is sound (single softmax - raw logits, energy passes >= 4);
  this is genuine model saturation on lab-style trained data. At 224 px the
  yellow-haloed brown lesions are legitimately early-blight-like; septoria's
  distinguishing pycnidia are not resolvable. Classifier UNCHANGED (per rule:
  no retraining without approval) - arbitration now happens in the symptom
  layer, which is the designed deterministic mitigation.
- Backend symptom_engine.py:
  - get_questions_for_candidates rewritten: deterministic ROUND-ROBIN (one
    question per candidate per pass by model score order; second pass takes
    each candidate's question 2) -> 2 per top-3 = up to 6 in Round A.
  - New optional exclude_question_ids (discovery rounds skip already-asked
    questions); per-candidate queues make exclusion safe.
  - MAX_QUESTIONS_LIMIT 5 -> 13 (Round A 6 + Round B 7).
- api/symptoms.py: CandidateQuestionsRequest gained exclude_question_ids;
  /questions + /verify docstrings updated; VerifyResponse already exposed
  full per-candidate assessments (unchanged contract otherwise).
- MOBILE crop-check.tsx (two-round arbitration, all deterministic, no AI):
  - Round A: 2 questions per top-3 candidate (max 6).
  - Final verify runs candidates = ALL 10 stable slugs (top-3 with scores,
    rest score=None) so symptom answers can promote a disease the model
    scored 0.00.
  - Round B discovery fires when the EVIDENCE-DOMINANT candidate is not
    CONFIRMED (SUPPORTED/INCONCLUSIVE/CONFLICTING): 1 question each for the
    7 remaining diseases (exclude_question_ids keeps Round A history).
    CONFIRMED (>=70% support) short-circuits Round A only.
  - Results screen adds an "Evidence ranking" card: top-2 candidates by
    (verdict rank, supporting-conflicting, model score) with symptom-match %,
    image-model % and verdict label - shows BOTH diseases with confidence,
    including "Also possible" for the other one.
- Example expected outcome for the septoria photo: Round A: EB ~0.56
  SUPPORTED (yellow halo yes, target rings no), LB/LM conflicting; Round B:
  septoria q1 (small circular spots w/ dark borders + tan/gray centers) ->
  CONFIRMED -> best evidence = Septoria Leaf Spot, early blight shown as
  "Also possible (image 95%)".
- Verification: pytest 42/42 (new round-robin + exclusion tests), tsc clean.
- For the user: restart uvicorn + reload the app bundle before retesting.
