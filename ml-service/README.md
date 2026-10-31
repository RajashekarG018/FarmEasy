# FarmEasy ML Service

FastAPI service for FarmEasy 2.0: **image validation → disease inference →
deterministic symptom verification**. No authentication — the app has no accounts.

## Endpoints

| Endpoint | Description |
|---|---|
| `POST /predict/tomato` | multipart image upload → validation gates → TorchScript MobileNetV2 → top-3 candidates + confidence band |
| `GET /symptoms/{slug}` | symptom questions for one disease (DB → bundled fallback) |
| `POST /symptoms/questions` | deterministic selection: up to 3 questions across the top model candidates |
| `POST /symptoms/verify` | rule-based evidence assessment (NO LLM/AI), multi-candidate |
| `GET /health` | model status, validator status, content source (`supabase` / `bundled`) |

Rate limiting: per-IP fixed window on `/predict` + `/symptoms`
(`RATE_LIMIT_PER_MINUTE`, default 90). Uploads capped at `MAX_UPLOAD_SIZE`.

## Setup

```bash
cd ml-service
python -m venv venv
.\venv\Scripts\activate          # POSIX: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env           # fill SUPABASE_URL / SUPABASE_ANON_KEY (optional)
```

**Model files (required, gitignored):**

```
app/models/Tomato/tomato_model.pt        # TorchScript, 10 tomato classes
app/models/Tomato/tomato_classes.json    # class-name list (order matches model output)
```

Run:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

`/health` reports `model_loaded`; a missing checkpoint yields **503** — the service
never fabricates a prediction.

## Tests

```bash
.\venv\Scripts\python.exe -m pytest tests/ -x -q
```

Covers: validation-first ordering (classifier never runs on rejected images),
OOD-gate rejections (synthetic images/noise), 503-on-missing-model, candidate
question selection (2 top + 1 runner-up), deterministic verdict thresholds,
evidence spec-vocabulary, and content-source fallback without Supabase config.

## Validation pipeline (fail-closed)

1. Content-type / size / decode / dimensions
2. HSV plant-pixel filter (≥ 5 % plant-coloured pixels)
3. CLIP zero-shot leaf check (rejects people, clothes, food, screens, …)
4. CLIP zero-shot tomato-vs-other-crop check
5. Post-inference OOD gates: entropy ≤ 1.5, max-logit ≥ 4.0, confidence ≥ 0.62

If the CLIP validator cannot load, **all uploads are rejected** with a clear
message — the classifier is never allowed to run on unvalidated images.

## Symptom engine (deterministic)

- Questions/rules fetched from Supabase (`is_active`, `review_status = published`)
  with a 5-minute cache; automatic fallback to the reviewed bundled pack.
- Verdict per candidate: `CONFIRMED` (support ≥ 70 %), `SUPPORTED` (≥ 40 %),
  `CONFLICTING` (conflict ≥ 50 %), else `INCONCLUSIVE`.
- Symptom evidence is always reported **separately** from the model score.

## Notes

- `app_env` / `log_level` remain available; secrets never include user data —
  the only Supabase access is anonymous read-only content.
- First request trunk: startup warms the CLIP validator and probes the checkpoint.
