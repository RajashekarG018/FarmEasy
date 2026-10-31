from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from collections import defaultdict, deque
from time import monotonic

from app.config import settings
from app.api import predict, symptoms
from app.services import symptom_engine
from app.services.validation import validation_service
from app.services.inference import inference_service

app = FastAPI(title="FarmEasy ML Service")

app.include_router(predict.router)
app.include_router(symptoms.router)


# ── OpenAI-compat discovery stub ─────────────────────────────────────────────
# Local AI tooling polls localhost for OpenAI-style endpoints (GET /v1/models).
# This service is deliberately LLM-free (fully deterministic pipeline), so the
# truthful response is an empty model list — turns recurring 404 log noise
# into a clean 200 without offering any LLM capability.
@app.get("/v1/models")
async def openai_models_discovery_stub() -> dict:
    return {"object": "list", "data": []}


# ── Simple per-minute rate limit (protects the CPU-bound inference path) ─────

class RateLimitMiddleware:
    """Fixed-window per-IP request limiter for expensive endpoints."""

    PROTECTED_PREFIXES = ("/predict", "/symptoms")

    def __init__(self, app) -> None:
        self.app = app
        self._hits: dict[str, deque[float]] = defaultdict(lambda: deque(maxlen=200))

    async def __call__(self, scope, receive, send):  # ASGI
        if scope["type"] != "http" or not any(
            scope["path"].startswith(p) for p in self.PROTECTED_PREFIXES
        ):
            await self.app(scope, receive, send)
            return

        client = scope.get("client")
        ip = client[0] if client else "unknown"
        limit = settings.rate_limit_per_minute
        now = monotonic()
        window_start = now - 60.0

        hits = self._hits[ip]
        while hits and hits[0] < window_start:
            hits.popleft()
        if len(hits) >= limit:
            response = JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please wait a moment and try again."},
            )
            await response(scope, receive, send)
            return
        hits.append(now)
        await self.app(scope, receive, send)


app.add_middleware(RateLimitMiddleware)


# ── Lifecycle: warm up validators so cap-touch users don't wait ───────────────

@app.on_event("startup")
async def startup_warmup() -> None:
    # Load the CLIP validator (downloads/loads weights if needed) and probe
    # the disease checkpoint status. Failures degrade gracefully via /health.
    import asyncio
    await validation_service.warmup()
    asyncio.get_running_loop().run_in_executor(
        None, lambda: inference_service.model_status("tomato")
    )


@app.get("/health")
async def health_check():
    model_ready, model_detail = inference_service.model_status("tomato")
    return {
        "status": "ok" if model_ready and validation_service.validator_ready() else "degraded",
        "model_loaded": model_ready,
        "model_detail": model_detail,
        "validator_ready": validation_service.validator_ready(),
        "symptom_content_source": (
            "supabase"
            if symptom_engine.content_service._index.loaded_from_db
            else "bundled"
        ),
    }
