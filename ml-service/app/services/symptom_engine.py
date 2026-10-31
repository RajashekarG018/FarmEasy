"""
Symptom Verification Engine for FarmEasy 2.0

Deterministic, rule-based symptom checker (NO AI / NO LLM).

Content model:
- Questions and rules are fetched from the Supabase content database
  (published + active rows only) and cached in memory for a short TTL.
- If Supabase is unreachable or not configured, the engine falls back to the
  bundled knowledge pack below (same content sources, reviewed offline pack).

Rule semantics (internal evidence types, mapped to spec vocabulary):
  supporting   → "supports"   the predicted disease
  conflicting  → "conflicts"  with the predicted disease
  insufficient → "neutral"    (no useful evidence either way)

Verdicts (for ONE candidate disease):
  CONFIRMED    – strong symptom agreement with the predicted disease
  SUPPORTED    – moderate symptom agreement
  INCONCLUSIVE – not enough clear evidence either way
  CONFLICTING  – symptoms contradict the predicted disease

Multi-candidate flow (top model candidates):
- get_questions_for_candidates() picks up to N questions deterministically:
  two from the highest-scoring candidate + one from the runner-up when
  available (purely score-ordered, no AI).
- evaluate_symptoms() assesses EVERY answered candidate and elects a dominant
  candidate. The initial model score is reported separately from symptom
  evidence — never merged into one probability.
"""

from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass, field
from typing import Literal, Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

# ── Types ────────────────────────────────────────────────────────────────────

Answer = Literal["yes", "no", "not_sure"]
EvidenceType = Literal["supporting", "conflicting", "insufficient"]
Verdict = Literal["CONFIRMED", "SUPPORTED", "INCONCLUSIVE", "CONFLICTING"]

# Spec vocabulary mapping (master prompt §6)
EVIDENCE_SPEC_LABEL: dict[EvidenceType, str] = {
    "supporting": "supports",
    "conflicting": "conflicts",
    "insufficient": "neutral",
}

MAX_QUESTIONS_LIMIT = 13  # Round A: 2 per top-3 (6) + Round B: 1 per remaining disease (7)


@dataclass
class SymptomQuestion:
    """A single symptom verification question."""
    id: str
    disease_slug: str
    question_text: str
    observable_symptom: str
    display_order: int


@dataclass
class SymptomRule:
    """How to interpret a specific answer to a question."""
    question_id: str
    answer: Answer
    evidence_type: EvidenceType
    weight: float
    explanation: str = ""


@dataclass
class CandidateAssessment:
    """Evidence assessment for one candidate disease."""
    slug: str
    model_score: Optional[float]
    supporting_score: float
    conflicting_score: float
    total_weight: float
    verdict: Verdict


@dataclass
class VerificationResult:
    """Final assessment returned after evaluating all answers."""
    verdict: Verdict
    dominant_slug: Optional[str]
    supporting_score: float
    conflicting_score: float
    total_weight: float
    message: str
    evidence_details: list[dict] = field(default_factory=list)
    candidate_assessments: list[CandidateAssessment] = field(default_factory=list)


# ── Symptom Knowledge Base (bundled fallback pack) ──────────────────────────
# Each disease has targeted, farmer-observable questions.
# Default rule pattern per question:
#   yes      → supporting   (weight 1.0)
#   no       → conflicting  (weight 0.8)
#   not_sure → insufficient (weight 0.3)

_QUESTIONS: list[SymptomQuestion] = [
    # ── bacterial-spot ───────────────────────────────────────────────────
    SymptomQuestion("bs-q1", "bacterial-spot", "Do you see small, dark, water-soaked spots on the leaves?", "Small dark water-soaked lesions", 1),
    SymptomQuestion("bs-q2", "bacterial-spot", "Are the spots irregularly shaped with yellow halos?", "Irregular spots with yellow halos", 2),
    SymptomQuestion("bs-q3", "bacterial-spot", "Are similar spots also appearing on stems or fruit?", "Spots on stems and fruit", 3),

    # ── early-blight ────────────────────────────────────────────────────
    SymptomQuestion("eb-q1", "early-blight", "Do you see dark brown concentric rings (target-like pattern) on lower leaves?", "Concentric ring lesions on lower leaves", 1),
    SymptomQuestion("eb-q2", "early-blight", "Are the affected leaves turning yellow around the spots?", "Yellowing around lesions", 2),
    SymptomQuestion("eb-q3", "early-blight", "Is the disease starting from the oldest (bottom) leaves and moving upward?", "Bottom-up disease progression", 3),

    # ── late-blight ─────────────────────────────────────────────────────
    SymptomQuestion("lb-q1", "late-blight", "Do you see large, irregularly shaped, water-soaked, greenish-black lesions?", "Large water-soaked dark lesions", 1),
    SymptomQuestion("lb-q2", "late-blight", "Is there a white fuzzy mold visible on the underside of the leaves?", "White mold on leaf underside", 2),
    SymptomQuestion("lb-q3", "late-blight", "Are the affected areas spreading rapidly, especially in cool wet weather?", "Rapid spread in cool wet conditions", 3),

    # ── leaf-mold ───────────────────────────────────────────────────────
    SymptomQuestion("lm-q1", "leaf-mold", "Do you see pale green or yellowish spots on the upper leaf surface?", "Pale green/yellow upper leaf spots", 1),
    SymptomQuestion("lm-q2", "leaf-mold", "Is there a velvety olive-green to brown mold on the underside of the leaves?", "Velvety mold on leaf underside", 2),
    SymptomQuestion("lm-q3", "leaf-mold", "Are the plants in a humid, poorly ventilated environment (e.g., greenhouse)?", "Humid/poorly ventilated environment", 3),

    # ── septoria-leaf-spot ──────────────────────────────────────────────
    SymptomQuestion("ss-q1", "septoria-leaf-spot", "Do you see many small circular spots with dark borders and tan/gray centers?", "Small circular spots with dark borders", 1),
    SymptomQuestion("ss-q2", "septoria-leaf-spot", "Are tiny black dots (pycnidia) visible in the center of the spots?", "Black dots in spot centers", 2),
    SymptomQuestion("ss-q3", "septoria-leaf-spot", "Is the disease starting from the lower leaves after fruit begins to set?", "Lower leaf onset after fruiting", 3),

    # ── spider-mites ────────────────────────────────────────────────────
    SymptomQuestion("sm-q1", "spider-mites", "Do you see tiny yellow or white speckles (stippling) on the leaf surface?", "Yellow/white stippling on leaves", 1),
    SymptomQuestion("sm-q2", "spider-mites", "Is there fine webbing visible on the underside of the leaves?", "Fine webbing under leaves", 2),
    SymptomQuestion("sm-q3", "spider-mites", "Are the leaves becoming bronze or dusty-looking and drying out?", "Bronze/dusty drying leaves", 3),

    # ── target-spot ─────────────────────────────────────────────────────
    SymptomQuestion("ts-q1", "target-spot", "Do you see brown spots with concentric rings (target-board pattern) on the leaves?", "Brown concentric ring spots", 1),
    SymptomQuestion("ts-q2", "target-spot", "Are the spots larger than 1 cm and sometimes merging together?", "Large merging spots", 2),
    SymptomQuestion("ts-q3", "target-spot", "Are spots also appearing on stems and fruit?", "Spots on stems and fruit", 3),

    # ── yellow-leaf-curl-virus ──────────────────────────────────────────
    SymptomQuestion("ylcv-q1", "yellow-leaf-curl-virus", "Are the leaves curling upward and becoming cupped?", "Upward leaf curling/cupping", 1),
    SymptomQuestion("ylcv-q2", "yellow-leaf-curl-virus", "Is there noticeable yellowing along the leaf margins?", "Yellowing at leaf margins", 2),
    SymptomQuestion("ylcv-q3", "yellow-leaf-curl-virus", "Is the plant stunted with reduced fruit production?", "Stunted growth, reduced fruit", 3),
    SymptomQuestion("ylcv-q4", "yellow-leaf-curl-virus", "Have you noticed whiteflies on or around the plants?", "Whitefly presence", 4),

    # ── mosaic-virus ────────────────────────────────────────────────────
    SymptomQuestion("mv-q1", "mosaic-virus", "Do the leaves show a mottled pattern of light and dark green areas?", "Mottled light/dark green pattern", 1),
    SymptomQuestion("mv-q2", "mosaic-virus", "Are the leaves distorted, curled, or fern-like in appearance?", "Distorted/curled/fern-like leaves", 2),
    SymptomQuestion("mv-q3", "mosaic-virus", "Is the plant showing stunted growth or reduced yield?", "Stunted growth, reduced yield", 3),

    # ── healthy ─────────────────────────────────────────────────────────
    SymptomQuestion("h-q1", "healthy", "Do the leaves appear uniformly green without spots or discolouration?", "Uniform green leaves", 1),
    SymptomQuestion("h-q2", "healthy", "Is the plant growing vigorously with no signs of wilting?", "Vigorous growth, no wilting", 2),
    SymptomQuestion("h-q3", "healthy", "Are there no visible pests, webs, or mold on the plant?", "No pests, webs, or mold", 3),
]

_RULE_EXPLANATIONS: dict[str, dict[Answer, str]] = {
    "yes": "The observed symptom is consistent with this disease.",
    "no": "The absence of this symptom argues against this disease.",
    "not_sure": "You are unsure — this observation carries no weight either way.",
}


def make_rules(question: SymptomQuestion) -> list[SymptomRule]:
    """Standard rules for one question (documented deterministic pattern):
    yes → supporting 1.0, no → conflicting 0.8, not_sure → insufficient 0.3."""
    weights: dict[Answer, tuple[EvidenceType, float]] = {
        "yes": ("supporting", 1.0),
        "no": ("conflicting", 0.8),
        "not_sure": ("insufficient", 0.3),
    }
    return [
        SymptomRule(
            question_id=question.id,
            answer=ans,
            evidence_type=evidence,
            weight=weight,
            explanation=_RULE_EXPLANATIONS[ans],
        )
        for ans, (evidence, weight) in weights.items()
    ]


_RULES: list[SymptomRule] = []
for _q in _QUESTIONS:
    _RULES.extend(make_rules(_q))

# ── Bundled-pack indexes (exported for tests) ─────────────────────────────────

_QUESTIONS_BY_SLUG: dict[str, list[SymptomQuestion]] = {}
for _q in _QUESTIONS:
    _QUESTIONS_BY_SLUG.setdefault(_q.disease_slug, []).append(_q)
for _slug in _QUESTIONS_BY_SLUG:
    _QUESTIONS_BY_SLUG[_slug].sort(key=lambda q: q.display_order)


# ── Shared runtime indexes (populated from DB or bundled pack) ───────────────

class _ContentIndex:
    """Questions + rules currently serving traffic (DB content or fallback)."""

    def __init__(self) -> None:
        self.questions_by_slug: dict[str, list[SymptomQuestion]] = dict(_QUESTIONS_BY_SLUG)
        self._rules_by_question: dict[str, dict[Answer, SymptomRule]] = {}
        for _r in _RULES:
            self._rules_by_question.setdefault(_r.question_id, {})[_r.answer] = _r  # type: ignore[index]
        self.question_slug_by_id: dict[str, str] = {
            q.id: q.disease_slug for _qs in self.questions_by_slug.values() for q in _qs
        }
        self.loaded_from_db = False

    def apply(self, questions: list[SymptomQuestion], rules: list[SymptomRule], from_db: bool) -> None:
        qs_by_slug: dict[str, list[SymptomQuestion]] = {}
        for q in questions:
            qs_by_slug.setdefault(q.disease_slug, []).append(q)
        for slug in qs_by_slug:
            qs_by_slug[slug].sort(key=lambda q: q.display_order)

        r_by_q: dict[str, dict[Answer, SymptomRule]] = {}
        for r in rules:
            r_by_q.setdefault(r.question_id, {})[r.answer] = r  # type: ignore[index]

        # Merge: DB rules first; keep any pack rules not shadowed by the same id.
        merged = dict(self._rules_by_question)
        merged.update(r_by_q)

        self.questions_by_slug = qs_by_slug
        self._rules_by_question = merged
        self.question_slug_by_id = {
            q.id: q.disease_slug for _qs in qs_by_slug.values() for q in _qs
        }
        self.loaded_from_db = from_db

    def rule_for(self, question_id: str, answer: Answer) -> SymptomRule | None:
        return self._rules_by_question.get(question_id, {}).get(answer)


# ── Supabase content provider (read-only, anon key) ─────────────────────────

def _supabase_configured() -> bool:
    return bool(settings.supabase_url and settings.supabase_anon_key)


async def _fetch_from_supabase() -> tuple[list[SymptomQuestion], list[SymptomRule]] | None:
    """Fetch published + active symptom questions and their rules.

    Uses a single PostgREST request with an embedded rules collection.
    Returns None (never raises) when Supabase is not configured or fails.
    """
    if not _supabase_configured():
        return None

    url = (
        f"{settings.supabase_url.rstrip('/')}/rest/v1/symptom_questions"
        "?select=id,disease_slug,question_text,observable_symptom,display_order,"
        "is_active,review_status,symptom_rules(answer,evidence_type,weight,explanation)"
        "&is_active=eq.true&review_status=eq.published"
        "&order=display_order.asc"
    )
    headers = {
        "apikey": settings.supabase_anon_key,
        "Authorization": f"Bearer {settings.supabase_anon_key}",
        "Accept": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            rows = resp.json()
    except Exception as exc:  # noqa: BLE001 — content is optional; fall back
        logger.warning("Could not load symptom content from Supabase: %s", exc)
        return None

    questions: list[SymptomQuestion] = []
    rules: list[SymptomRule] = []
    for row in rows:
        q = SymptomQuestion(
            id=str(row["id"]),
            disease_slug=row["disease_slug"],
            question_text=row["question_text"],
            observable_symptom=row["observable_symptom"],
            display_order=int(row.get("display_order", 1)),
        )
        questions.append(q)
        for rule_row in row.get("symptom_rules") or []:
            answer = rule_row.get("answer")
            if answer not in ("yes", "no", "not_sure"):
                continue
            evidence = rule_row.get("evidence_type")
            if evidence not in ("supporting", "conflicting", "insufficient"):
                continue
            rules.append(
                SymptomRule(
                    question_id=q.id,
                    answer=answer,
                    evidence_type=evidence,
                    weight=float(rule_row.get("weight", 1.0)),
                    explanation=rule_row.get("explanation") or "",
                )
            )

    if not questions:
        return None
    return questions, rules


# ── Cached content service ────────────────────────────────────────────────────

class SymptomContentService:
    """Caches Supabase symptom content with a TTL; falls back to the bundled pack."""

    def __init__(self) -> None:
        self._index = _ContentIndex()
        self._loaded_at: float = 0.0
        self._lock = asyncio.Lock()

    async def get_index(self, force_refresh: bool = False) -> _ContentIndex:
        async with self._lock:
            now = time.time()
            expired = (now - self._loaded_at) > settings.symptom_content_cache_ttl
            if force_refresh or expired or self._loaded_at == 0.0:
                fetched = await _fetch_from_supabase()
                if fetched is not None:
                    self._index.apply(fetched[0], fetched[1], from_db=True)
                    self._loaded_at = now
                elif self._loaded_at == 0.0:
                    # First load failed or Supabase not configured → bundled pack.
                    self._loaded_at = now  # avoid refetching every request during outage
                    if _supabase_configured():
                        logger.warning("Supabase symptom content unavailable — using bundled pack.")
                # If already had DB content but refresh failed, keep serving stale
                # content until TTL passes again (documented graceful degradation).
            return self._index

    async def warmup(self) -> None:
        await self.get_index()


content_service = SymptomContentService()


# ── Public API ───────────────────────────────────────────────────────────────

def _question_to_dict(q: SymptomQuestion) -> dict:
    return {
        "id": q.id,
        "disease_slug": q.disease_slug,
        "question_text": q.question_text,
        "observable_symptom": q.observable_symptom,
        "display_order": q.display_order,
    }


async def get_questions(disease_slug: str) -> list[dict]:
    """Return symptom verification questions for ONE disease slug.

    Returns [] for unknown slugs or outages without content.
    """
    index = await content_service.get_index()
    return [_question_to_dict(q) for q in index.questions_by_slug.get(disease_slug, [])]


async def get_questions_for_candidates(
    candidates: list[dict],
    max_questions: int = 6,
    exclude_question_ids: list[str] | None = None,
) -> list[dict]:
    """
    Deterministic question selection across the model's leading candidates.

    Selection rule (documented, no AI):
      1. Candidates sorted by model score, descending.
      2. ROUND-ROBIN: the first pass takes each candidate's FIRST question
         (question 1), the second pass takes each candidate's SECOND question,
         and so on — so with 3 candidates and max 6, every candidate gets
         exactly 2 questions before any candidate gets a third.
      3. `exclude_question_ids` keeps question ids already asked in an earlier
         round out of later rounds (e.g. the discovery round that verifies
         diseases the image model did not propose).
      4. Candidates with no questions are skipped; the scan stops when no
         candidate has an unasked question left.

    candidates: [{"slug": str, "score": float | None}, ...]
    """
    index = await content_service.get_index()
    max_questions = max(1, min(max_questions, MAX_QUESTIONS_LIMIT))
    exclude = set(exclude_question_ids or [])

    ordered = sorted(
        candidates,
        key=lambda c: (c.get("score") if c.get("score") is not None else 0.0),
        reverse=True,
    )

    candidates_with_questions = [
        c for c in ordered
        if index.questions_by_slug.get(c.get("slug", ""))
    ]
    if not candidates_with_questions:
        return []

    selected: list[SymptomQuestion] = []
    chosen_ids: set[str] = set()
    exclude = set(exclude_question_ids or [])

    # Per-candidate queue of still-eligible questions (score order). Each
    # round takes the queue head of every candidate until the cap is hit.
    queues: dict[str, list[SymptomQuestion]] = {
        c["slug"]: [
            q for q in index.questions_by_slug[c["slug"]] if q.id not in exclude
        ]
        for c in candidates_with_questions
    }

    while len(selected) < max_questions:
        progressed = False
        for cand in candidates_with_questions:
            q_list = queues.get(cand["slug"]) or []
            if not q_list:
                continue
            q = q_list.pop(0)
            selected.append(q)
            chosen_ids.add(q.id)
            progressed = True
            if len(selected) >= max_questions:
                break
        if not progressed:
            break

    return [_question_to_dict(q) for q in selected[:max_questions]]


def _assess_candidate(
    index: _ContentIndex,
    slug: str,
    model_score: Optional[float],
    answers: list[dict],
) -> CandidateAssessment:
    """Evaluate answers against ONE candidate's rules (deterministic)."""
    supporting = 0.0
    conflicting = 0.0
    total = 0.0

    for ans in answers:
        qid = ans.get("question_id", "")
        answer_val: Answer = ans.get("answer", "not_sure")  # type: ignore[assignment]
        if answer_val not in ("yes", "no", "not_sure"):
            answer_val = "not_sure"

        # Only answers to THIS candidate's own questions contribute evidence.
        # (Answers to another candidate's questions are skipped.)
        if index.question_slug_by_id.get(qid) != slug:
            continue

        rule = index.rule_for(qid, answer_val)
        if rule is None:
            continue
        total += rule.weight
        if rule.evidence_type == "supporting":
            supporting += rule.weight
        elif rule.evidence_type == "conflicting":
            conflicting += rule.weight

    if total == 0:
        verdict: Verdict = "INCONCLUSIVE"
    else:
        support_ratio = supporting / total
        conflict_ratio = conflicting / total
        if support_ratio >= 0.7:
            verdict = "CONFIRMED"
        elif support_ratio >= 0.4:
            verdict = "SUPPORTED"
        elif conflict_ratio >= 0.5:
            verdict = "CONFLICTING"
        else:
            verdict = "INCONCLUSIVE"

    return CandidateAssessment(
        slug=slug,
        model_score=model_score,
        supporting_score=round(supporting, 2),
        conflicting_score=round(conflicting, 2),
        total_weight=round(total, 2),
        verdict=verdict,
    )


def _humanize_slug(slug: str) -> str:
    return (slug or "").replace("-", " ").title()


def _candidate_message(assessment: CandidateAssessment) -> str:
    name = _humanize_slug(assessment.slug)
    if assessment.verdict == "CONFIRMED":
        return (
            f"Your observed symptoms strongly support {name}. "
            "Follow the recommended treatment plan."
        )
    if assessment.verdict == "SUPPORTED":
        return (
            f"Your observed symptoms are partially consistent with {name}. "
            "Monitor the plant closely and consider consulting a local "
            "agricultural expert."
        )
    if assessment.verdict == "CONFLICTING":
        return (
            f"Your observed symptoms do not align well with {name}. "
            "Consider consulting an agricultural expert or your nearest "
            "Krishi Vigyan Kendra (KVK) for a professional assessment."
        )
    return (
        f"There is not enough information about {name} yet. Try observing "
        "the plant over the next few days and re-assess, or consult a "
        "local expert."
    )


async def evaluate_symptoms(
    candidates: list[dict],
    answers: list[dict],
) -> VerificationResult:
    """
    Evaluate farmer answers across ALL candidate diseases (deterministic).

    candidates: [{"slug": str, "score": float | None}, ...]
    answers:    [{"question_id": str, "answer": "yes"|"no"|"not_sure"}, ...]

    The dominant candidate is the one with the highest
    (supporting_score - conflicting_score); ties go to the higher model score.

    Note: symptom evidence is reported SEPARATELY from the model score — it is
    never merged into or used to inflate any prediction probability.
    """
    index = await content_service.get_index()
    assessments = [
        _assess_candidate(index, c.get("slug", ""), c.get("score"), answers)
        for c in candidates
    ]

    if not assessments:
        return VerificationResult(
            verdict="INCONCLUSIVE",
            dominant_slug=None,
            supporting_score=0.0,
            conflicting_score=0.0,
            total_weight=0.0,
            message="Unable to evaluate symptoms — no candidates were provided.",
        )

    answered_total = sum(a.total_weight for a in assessments)
    if answered_total == 0:
        return VerificationResult(
            verdict="INCONCLUSIVE",
            dominant_slug=assessments[0].slug,
            supporting_score=0.0,
            conflicting_score=0.0,
            total_weight=0.0,
            message="Unable to evaluate symptoms — no valid responses were provided.",
        )

    dominant = max(
        assessments,
        key=lambda a: (a.supporting_score - a.conflicting_score,
                       a.model_score if a.model_score is not None else 0.0),
    )

    verdict = dominant.verdict
    message = _candidate_message(dominant)

    # Note any alternate candidate the symptoms instead support.
    alternates = [
        a for a in assessments
        if a.slug != dominant.slug and a.verdict in ("CONFIRMED", "SUPPORTED")
    ]
    if alternates and verdict in ("INCONCLUSIVE", "CONFLICTING"):
        alt_names = " / ".join(_humanize_slug(a.slug) for a in alternates)
        message += f" Your observations also match {alt_names}."

    # Detail rows with spec vocabulary + explanations.
    evidence_details: list[dict] = []
    index_rules = index
    for ans in answers:
        qid = ans.get("question_id", "")
        answer_val = ans.get("answer", "not_sure")
        if answer_val not in ("yes", "no", "not_sure"):
            answer_val = "not_sure"
        rule = index_rules.rule_for(qid, answer_val)  # type: ignore[union-attr]
        if rule is None:
            continue
        evidence_details.append({
            "question_id": qid,
            "answer": answer_val,
            "evidence_type": rule.evidence_type,
            "evidence_effect": EVIDENCE_SPEC_LABEL[rule.evidence_type],
            "weight": rule.weight,
            "explanation": rule.explanation,
        })

    return VerificationResult(
        verdict=verdict,
        dominant_slug=dominant.slug,
        supporting_score=dominant.supporting_score,
        conflicting_score=dominant.conflicting_score,
        total_weight=dominant.total_weight,
        message=message,
        evidence_details=evidence_details,
        candidate_assessments=assessments,
    )


