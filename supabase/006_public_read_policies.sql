-- ============================================================================
-- Migration 006: Public Read Policies & Analyses Table Fix
--
-- 1. RLS policies allowing 'anon' role to SELECT from knowledge tables
-- 2. Adds optional crop_type column to analyses table (IF NOT EXISTS)
-- ============================================================================

-- ── Public Read Policies ────────────────────────────────────────────────────

-- disease_info: anyone can read published disease information
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'disease_info' AND policyname = 'Allow public read on disease_info'
    ) THEN
        CREATE POLICY "Allow public read on disease_info"
            ON public.disease_info
            FOR SELECT
            TO anon, authenticated
            USING (review_status = 'published');
    END IF;
END $$;

-- symptom_questions: anyone can read symptom questions
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'symptom_questions' AND policyname = 'Allow public read on symptom_questions'
    ) THEN
        CREATE POLICY "Allow public read on symptom_questions"
            ON public.symptom_questions
            FOR SELECT
            TO anon, authenticated
            USING (true);
    END IF;
END $$;

-- symptom_rules: anyone can read symptom rules
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'symptom_rules' AND policyname = 'Allow public read on symptom_rules'
    ) THEN
        CREATE POLICY "Allow public read on symptom_rules"
            ON public.symptom_rules
            FOR SELECT
            TO anon, authenticated
            USING (true);
    END IF;
END $$;

-- cultivation_tips: anyone can read tips
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'cultivation_tips' AND policyname = 'Allow public read on cultivation_tips'
    ) THEN
        CREATE POLICY "Allow public read on cultivation_tips"
            ON public.cultivation_tips
            FOR SELECT
            TO anon, authenticated
            USING (true);
    END IF;
END $$;

-- ── Analyses Table Fix ──────────────────────────────────────────────────────
-- Add crop_type column safely (the frontend was trying to insert this column
-- but it didn't exist, causing insert failures for logged-in users).

ALTER TABLE public.analyses ADD COLUMN IF NOT EXISTS crop_type text;
