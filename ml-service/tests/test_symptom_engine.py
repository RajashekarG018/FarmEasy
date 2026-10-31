"""
Tests for the Symptom Verification Engine (deterministic, no AI).

Covers:
- get_questions: known slug, unknown slug, ordering, activation minimum
- get_questions_for_candidates: 2-from-top + 1-from-runner-up selection
- evaluate_symptoms: all-yes (CONFIRMED), all-no (CONFLICTING), mixed
  (SUPPORTED/INCONCLUSIVE), unknown candidates, empty answers
- Determinism: identical inputs produce identical outputs
- Content source without Supabase config: bundled pack
"""

import pytest

from app.services.symptom_engine import (  # noqa: F401
    get_questions,
    get_questions_for_candidates,
    evaluate_symptoms,
    content_service,
    _QUESTIONS_BY_SLUG,
)


# Fixtures -------------------------------------------------------------------

@pytest.fixture
def no_supabase(monkeypatch):
    """Force the bundled pack by clearing Supabase configuration."""
    from app.config import settings

    monkeypatch.setattr(settings, "supabase_url", "")
    monkeypatch.setattr(settings, "supabase_anon_key", "")


@pytest.mark.anyio
class TestGetQuestions:
    """Tests for the get_questions lookup function."""

    async def test_known_slug_returns_questions(self, no_supabase):
        qs = await get_questions("bacterial-spot")
        assert len(qs) == 3
        assert all("id" in q and "question_text" in q for q in qs)

    async def test_questions_are_ordered(self, no_supabase):
        qs = await get_questions("early-blight")
        orders = [q["display_order"] for q in qs]
        assert orders == sorted(orders)

    async def test_unknown_slug_returns_empty(self, no_supabase):
        assert await get_questions("nonexistent-disease") == []

    async def test_all_diseases_have_questions(self, no_supabase):
        for slug, questions in _QUESTIONS_BY_SLUG.items():
            assert len(questions) >= 2, f"{slug} has fewer than 2 questions"

    async def test_healthy_has_questions(self, no_supabase):
        assert len(await get_questions("healthy")) >= 2

    async def test_content_source_is_bundled_without_supabase(self, no_supabase):
        await get_questions("bacterial-spot")
        index = await content_service.get_index()
        assert index.loaded_from_db is False


@pytest.mark.anyio
class TestCandidateQuestionSelection:
    """Deterministic round-robin top-candidate question selection."""

    async def test_round_robin_one_each_then_second_each(self, no_supabase):
        candidates = [
            {"slug": "early-blight", "score": 0.70},
            {"slug": "late-blight", "score": 0.15},
        ]
        qs = await get_questions_for_candidates(candidates, max_questions=3)
        slugs = [q["disease_slug"] for q in qs]
        assert slugs == ["early-blight", "late-blight", "early-blight"]

    async def test_two_per_top_three(self, no_supabase):
        candidates = [
            {"slug": "early-blight", "score": 0.70},
            {"slug": "late-blight", "score": 0.15},
            {"slug": "bacterial-spot", "score": 0.10},
        ]
        qs = await get_questions_for_candidates(candidates, max_questions=6)
        slugs = [q["disease_slug"] for q in qs]
        # question 1 of each, then question 2 of each
        assert slugs == [
            "early-blight", "late-blight", "bacterial-spot",
            "early-blight", "late-blight", "bacterial-spot",
        ]

    async def test_no_runner_up_gives_three_from_top(self, no_supabase):
        candidates = [{"slug": "mosaic-virus", "score": 0.66}]
        qs = await get_questions_for_candidates(candidates, max_questions=3)
        assert [q["disease_slug"] for q in qs] == ["mosaic-virus", "mosaic-virus", "mosaic-virus"]

    async def test_respects_max_questions(self, no_supabase):
        candidates = [
            {"slug": "early-blight", "score": 0.6},
            {"slug": "bacterial-spot", "score": 0.2},
        ]
        qs = await get_questions_for_candidates(candidates, max_questions=2)
        assert len(qs) == 2

    async def test_unknown_slugs_yield_empty(self, no_supabase):
        candidates = [{"slug": "nope", "score": 0.9}]
        assert await get_questions_for_candidates(candidates) == []

    async def test_ignores_score_ordering_for_unknown(self, no_supabase):
        """A candidate with a higher score but NO questions is skipped."""
        candidates = [
            {"slug": "nope", "score": 0.99},
            {"slug": "leaf-mold", "score": 0.4},
        ]
        qs = await get_questions_for_candidates(candidates)
        assert qs and all(q["disease_slug"] == "leaf-mold" for q in qs)

    async def test_exclude_question_ids_hits_next_question(self, no_supabase):
        """Discovery round: excluded ids are skipped, remaining pick up."""
        candidates = [
            {"slug": "early-blight", "score": 0.70},
            {"slug": "late-blight", "score": 0.15},
        ]
        qs = await get_questions_for_candidates(
            candidates, max_questions=2,
            exclude_question_ids=["eb-q1", "lb-q1"],
        )
        assert [q["id"] for q in qs] == ["eb-q2", "lb-q2"]


@pytest.mark.anyio
class TestEvaluateSymptoms:
    """Deterministic multi-candidate evaluation."""

    async def test_all_yes_gives_confirmed(self, no_supabase):
        qs = await get_questions("bacterial-spot")
        answers = [{"question_id": q["id"], "answer": "yes"} for q in qs]
        result = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.9}], answers=answers
        )
        assert result.verdict == "CONFIRMED"
        assert result.dominant_slug == "bacterial-spot"

    async def test_all_no_gives_conflicting(self, no_supabase):
        qs = await get_questions("bacterial-spot")
        answers = [{"question_id": q["id"], "answer": "no"} for q in qs]
        result = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.9}], answers=answers
        )
        assert result.verdict == "CONFLICTING"

    async def test_mixed_gives_supported(self, no_supabase):
        # ylcv has 4 questions: yes(1.0) + no(0.8) + not_sure(0.3) + not_sure(0.3)
        # → support_ratio = 1.0 / 2.4 ≈ 0.42 → SUPPORTED
        qs = await get_questions("yellow-leaf-curl-virus")
        answers = [
            {"question_id": qs[0]["id"], "answer": "yes"},
            {"question_id": qs[1]["id"], "answer": "no"},
            {"question_id": qs[2]["id"], "answer": "not_sure"},
            {"question_id": qs[3]["id"], "answer": "not_sure"},
        ]
        result = await evaluate_symptoms(
            candidates=[{"slug": "yellow-leaf-curl-virus", "score": 0.9}], answers=answers
        )
        assert result.verdict == "SUPPORTED"

    async def test_not_sure_gives_inconclusive(self, no_supabase):
        qs = await get_questions("bacterial-spot")
        answers = [{"question_id": q["id"], "answer": "not_sure"} for q in qs]
        result = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.9}], answers=answers
        )
        assert result.verdict == "INCONCLUSIVE"

    async def test_unknown_candidate_inconclusive(self, no_supabase):
        result = await evaluate_symptoms(
            candidates=[{"slug": "does-not-exist", "score": 0.5}],
            answers=[{"question_id": "x", "answer": "yes"}],
        )
        assert result.verdict == "INCONCLUSIVE"

    async def test_empty_answers_inconclusive(self, no_supabase):
        result = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.5}], answers=[]
        )
        assert result.verdict == "INCONCLUSIVE"

    async def test_symptoms_instead_support_runner_up(self, no_supabase):
        """Top candidate contradicted, runner-up supported → dominant flips."""
        top_qs = await get_questions("early-blight")
        alt_qs = await get_questions("leaf-mold")
        answers = [
            {"question_id": top_qs[0]["id"], "answer": "no"},
            {"question_id": top_qs[1]["id"], "answer": "no"},
            {"question_id": alt_qs[0]["id"], "answer": "yes"},
            {"question_id": alt_qs[1]["id"], "answer": "yes"},
        ]
        result = await evaluate_symptoms(
            candidates=[
                {"slug": "early-blight", "score": 0.55},
                {"slug": "leaf-mold", "score": 0.25},
            ],
            answers=answers,
        )
        assert result.dominant_slug == "leaf-mold"
        assert result.verdict == "CONFIRMED"

    async def test_evidence_details_use_spec_vocabulary(self, no_supabase):
        qs = await get_questions("bacterial-spot")
        answers = [
            {"question_id": qs[0]["id"], "answer": "yes"},
            {"question_id": qs[1]["id"], "answer": "no"},
        ]
        result = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.9}], answers=answers
        )
        effects = {d["evidence_effect"] for d in result.evidence_details}
        assert effects <= {"supports", "conflicts", "neutral"}
        assert all("explanation" in d for d in result.evidence_details)

    async def test_deterministic(self, no_supabase):
        qs = await get_questions("bacterial-spot")
        answers = [
            {"question_id": qs[0]["id"], "answer": "yes"},
            {"question_id": qs[1]["id"], "answer": "not_sure"},
        ]
        a = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.9}], answers=answers
        )
        b = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.9}], answers=answers
        )
        assert a.verdict == b.verdict
        assert a.supporting_score == b.supporting_score
        assert a.conflicting_score == b.conflicting_score

    async def test_no_ai_artifacts_in_output(self, no_supabase):
        """Board sanity: output only contains deterministic, documented fields."""
        qs = await get_questions("bacterial-spot")
        answers = [{"question_id": qs[0]["id"], "answer": "yes"}]
        result = await evaluate_symptoms(
            candidates=[{"slug": "bacterial-spot", "score": 0.9}], answers=answers
        )
        assert set(result.evidence_details[0].keys()) == {
            "question_id", "answer", "evidence_type", "evidence_effect",
            "weight", "explanation",
        }
