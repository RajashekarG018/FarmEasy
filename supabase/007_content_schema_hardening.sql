-- ============================================================================
-- Migration 007: Content Schema Hardening (ADDITIVE ONLY — no drops, no renames)
--
-- Aligns content tables with the master specification while keeping the
-- existing `disease_info` table name (approved decision D3).
--
-- Adds:
--   symptom_questions.unique_key / is_active / source_url / review_status
--   symptom_rules.explanation           (+ backfilled explanations)
--   cultivation_tips.review_status / source_url
--
-- Preserves existing data; every statement is idempotent and safe to re-run.
-- Table `diseases` in the specification maps to existing `disease_info`.
--
-- VERIFY AFTER RUNNING (Supabase SQL editor):
--   select column_name from information_schema.columns
--    where table_name = 'symptom_questions'
--      and column_name in ('unique_key','is_active','source_url','review_status');
--   select count(*) from symptom_rules where explanation is not null;
-- ============================================================================

-- ── symptom_questions ─────────────────────────────────────────────────────────

ALTER TABLE public.symptom_questions
  ADD COLUMN IF NOT EXISTS unique_key text;

ALTER TABLE public.symptom_questions
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.symptom_questions
  ADD COLUMN IF NOT EXISTS source_url text;

ALTER TABLE public.symptom_questions
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'published'
    CHECK (review_status IN ('published', 'draft'));

-- Backfill a deterministic, human-readable unique key for seeded rows
-- (slug + display order); rows with keys already set are untouched.
UPDATE public.symptom_questions
   SET unique_key = disease_slug || '-q' || display_order
 WHERE unique_key IS NULL;

-- Enforce uniqueness only where a key exists (non-destructive partial index).
CREATE UNIQUE INDEX IF NOT EXISTS symptom_questions_unique_key_uidx
  ON public.symptom_questions (unique_key)
  WHERE unique_key IS NOT NULL;

-- Common lookup index: questions for a disease, activation-aware.
CREATE INDEX IF NOT EXISTS symptom_questions_slug_order_idx
  ON public.symptom_questions (disease_slug, display_order)
  WHERE is_active = true
    AND review_status = 'published';

-- ── symptom_rules ─────────────────────────────────────────────────────────────

ALTER TABLE public.symptom_rules
  ADD COLUMN IF NOT EXISTS explanation text;

-- Backfill explanations from the parent question + evidence type.
UPDATE public.symptom_rules r
   SET explanation = CASE r.evidence_type
       WHEN 'supporting'  THEN 'The observed symptom is consistent with this disease.'
       WHEN 'conflicting' THEN 'The absence of this symptom argues against this disease.'
       ELSE 'You are unsure — this observation carries no weight either way.'
     END
  FROM public.symptom_questions q
 WHERE r.question_id = q.id
   AND (r.explanation IS NULL OR r.explanation = '');

-- ── cultivation_tips ─────────────────────────────────────────────────────────

ALTER TABLE public.cultivation_tips
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'published'
    CHECK (review_status IN ('published', 'draft'));

ALTER TABLE public.cultivation_tips
  ADD COLUMN IF NOT EXISTS source_url text;

-- ── Notes ────────────────────────────────────────────────────────────────────
-- 1. Multi-candidate symptom selection (2 questions from top candidate + 1 from
--    the runner-up) requires NO schema change: questions stay single-slug and
--    the service fetches per-candidate sets (approved decision D4a).
-- 2. RLS: 006_public_read_policies.sql already grants anon SELECT on these
--    tables; new columns inherit table-level policy (no extra policies needed).
--    Privileged/row-securing access remains server-side only.
-- 3. Auth remnants (profiles/analyses/trigger/crop-images bucket) were
--    intentionally LEFT UNTOUCHED per approved decision D7.
-- ============================================================================
