"""
Symptoms API Router — Symptom Verification Endpoints

GET  /symptoms/{slug}     → Questions for one disease slug
POST /symptoms/questions  → Deterministic question selection across the top
                            model candidates (up to 3, one shown at a time)
POST /symptoms/verify     → Deterministic evidence assessment across candidates

The engine is strictly rule-based: no LLM / generative AI / chatbot.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import List, Literal, Optional

from app.services import symptom_engine

router = APIRouter(prefix="/symptoms", tags=["Symptom Verification"])


# ── Schemas ──────────────────────────────────────────────────────────────────

class QuestionOut(BaseModel):
    id: str
    disease_slug: str
    question_text: str
    observable_symptom: str
    display_order: int


class QuestionsResponse(BaseModel):
    disease_slug: Optional[str] = None
    questions: list[QuestionOut]
    source: Literal["supabase", "bundled"]


class CandidateIn(BaseModel):
    slug: str = Field(..., description="Disease slug of a model candidate")
    score: Optional[float] = Field(
        None, ge=0.0, le=1.0, description="Raw model score (used for ordering only)"
    )


class CandidateQuestionsRequest(BaseModel):
    candidates: list[CandidateIn] = Field(
        ..., description="Leading candidates from the disease model, e.g. top-3"
    )
    max_questions: int = Field(6, ge=1, le=symptom_engine.MAX_QUESTIONS_LIMIT)
    exclude_question_ids: list[str] = Field(
        default_factory=list,
        description="Question ids already asked in an earlier round (kept out of selection).",
    )


class AnswerIn(BaseModel):
    question_id: str
    answer: Literal["yes", "no", "not_sure"]


class VerifyRequest(BaseModel):
    candidates: Optional[list[CandidateIn]] = Field(
        None, description="Leading candidates from the disease model"
    )
    disease_slug: Optional[str] = Field(
        None, description="Legacy single-candidate form"
    )
    answers: list[AnswerIn] = Field(..., description="Farmer's answers")


class EvidenceDetail(BaseModel):
    question_id: str
    answer: str
    evidence_type: Literal["supporting", "conflicting", "insufficient"]
    evidence_effect: Literal["supports", "conflicts", "neutral"]
    weight: float
    explanation: str = ""


class CandidateAssessmentOut(BaseModel):
    slug: str
    model_score: Optional[float] = None
    supporting_score: float
    conflicting_score: float
    total_weight: float
    verdict: Literal["CONFIRMED", "SUPPORTED", "INCONCLUSIVE", "CONFLICTING"]


class VerifyResponse(BaseModel):
    verdict: Literal["CONFIRMED", "SUPPORTED", "INCONCLUSIVE", "CONFLICTING"]
    dominant_slug: Optional[str]
    supporting_score: float
    conflicting_score: float
    total_weight: float
    message: str
    evidence_details: list[EvidenceDetail]
    candidate_assessments: list[CandidateAssessmentOut]


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/{disease_slug}", response_model=QuestionsResponse)
async def get_symptom_questions(disease_slug: str):
    """Return targeted symptom verification questions for one disease slug."""
    questions = await symptom_engine.get_questions(disease_slug)
    if not questions:
        raise HTTPException(
            status_code=404,
            detail=f"No symptom questions available for disease slug: '{disease_slug}'.",
        )
    index = await symptom_engine.content_service.get_index()
    return QuestionsResponse(
        disease_slug=disease_slug,
        questions=[QuestionOut(**q) for q in questions],
        source="supabase" if index.loaded_from_db else "bundled",
    )


@router.post("/questions", response_model=QuestionsResponse)
async def select_candidate_questions(body: CandidateQuestionsRequest):
    """
    Deterministically pick questions across the given candidates by
    round-robin (question 1 of each candidate, then question 2 of each, ...).
    Round A passes the model's top-3 (2 each = 6); the optional discovery
    round passes the remaining diseases (1 each) with exclude_question_ids
    set to everything already asked.
    """
    if not body.candidates:
        raise HTTPException(status_code=400, detail="At least one candidate is required.")

    selected = await symptom_engine.get_questions_for_candidates(
        candidates=[c.model_dump() for c in body.candidates],
        max_questions=body.max_questions,
        exclude_question_ids=body.exclude_question_ids,
    )
    if not selected:
        raise HTTPException(
            status_code=404,
            detail="No symptom questions are available for the provided candidates.",
        )

    index = await symptom_engine.content_service.get_index()
    return QuestionsResponse(
        disease_slug=body.candidates[0].slug,
        questions=[QuestionOut(**q) for q in selected],
        source="supabase" if index.loaded_from_db else "bundled",
    )


@router.post("/verify", response_model=VerifyResponse)
async def verify_symptoms(body: VerifyRequest):
    """Evaluate the farmer's answers and return the evidence assessment."""
    if body.candidates:
        candidates = [c.model_dump() for c in body.candidates]
    elif body.disease_slug:
        candidates = [{"slug": body.disease_slug, "score": None}]
    else:
        raise HTTPException(
            status_code=400,
            detail="Provide either 'candidates' or legacy 'disease_slug'.",
        )

    result = await symptom_engine.evaluate_symptoms(
        candidates=candidates,
        answers=[{"question_id": a.question_id, "answer": a.answer} for a in body.answers],
    )
    return VerifyResponse(
        verdict=result.verdict,
        dominant_slug=result.dominant_slug,
        supporting_score=result.supporting_score,
        conflicting_score=result.conflicting_score,
        total_weight=result.total_weight,
        message=result.message,
        evidence_details=[
            EvidenceDetail(**d) for d in result.evidence_details
        ],
        candidate_assessments=[
            CandidateAssessmentOut(
                slug=a.slug,
                model_score=a.model_score,
                supporting_score=a.supporting_score,
                conflicting_score=a.conflicting_score,
                total_weight=a.total_weight,
                verdict=a.verdict,
            )
            for a in result.candidate_assessments
        ],
    )
