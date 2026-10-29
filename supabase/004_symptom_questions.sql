-- ============================================================================
-- Migration 004: Symptom Questions & Rules
-- Creates symptom_questions and symptom_rules tables with seed data
-- for interactive symptom verification.
-- ============================================================================

-- ── Symptom Questions Table ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.symptom_questions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    disease_slug    text NOT NULL REFERENCES public.disease_info(slug) ON DELETE CASCADE,
    question_text   text NOT NULL,
    observable_symptom text NOT NULL,
    display_order   int NOT NULL DEFAULT 1
);

ALTER TABLE public.symptom_questions ENABLE ROW LEVEL SECURITY;

-- ── Symptom Rules Table ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.symptom_rules (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id     uuid NOT NULL REFERENCES public.symptom_questions(id) ON DELETE CASCADE,
    answer          text NOT NULL CHECK (answer IN ('yes', 'no', 'not_sure')),
    evidence_type   text NOT NULL CHECK (evidence_type IN ('supporting', 'conflicting', 'insufficient')),
    weight          real NOT NULL DEFAULT 1.0
);

ALTER TABLE public.symptom_rules ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Seed Data: Questions & Rules for Each Disease
-- Using a DO block with variables for question UUIDs
-- ============================================================================

DO $$
DECLARE
    q_id uuid;
BEGIN

    -- ── bacterial-spot ──────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'bacterial-spot', 'Do you see small, dark, water-soaked spots on the leaves?', 'Small dark water-soaked lesions', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'bacterial-spot', 'Are the spots irregularly shaped with yellow halos?', 'Irregular spots with yellow halos', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'bacterial-spot', 'Are similar spots also appearing on stems or fruit?', 'Spots on stems and fruit', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── early-blight ────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'early-blight', 'Do you see dark brown concentric rings (target-like pattern) on lower leaves?', 'Concentric ring lesions on lower leaves', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'early-blight', 'Are the affected leaves turning yellow around the spots?', 'Yellowing around lesions', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'early-blight', 'Is the disease starting from the oldest (bottom) leaves and moving upward?', 'Bottom-up disease progression', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── late-blight ─────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'late-blight', 'Do you see large, irregularly shaped, water-soaked, greenish-black lesions?', 'Large water-soaked dark lesions', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'late-blight', 'Is there a white fuzzy mold visible on the underside of the leaves?', 'White mold on leaf underside', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'late-blight', 'Are the affected areas spreading rapidly, especially in cool wet weather?', 'Rapid spread in cool wet conditions', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── leaf-mold ───────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'leaf-mold', 'Do you see pale green or yellowish spots on the upper leaf surface?', 'Pale green/yellow upper leaf spots', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'leaf-mold', 'Is there a velvety olive-green to brown mold on the underside of the leaves?', 'Velvety mold on leaf underside', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'leaf-mold', 'Are the plants in a humid, poorly ventilated environment (e.g., greenhouse)?', 'Humid/poorly ventilated environment', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── septoria-leaf-spot ──────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'septoria-leaf-spot', 'Do you see many small circular spots with dark borders and tan/gray centers?', 'Small circular spots with dark borders', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'septoria-leaf-spot', 'Are tiny black dots (pycnidia) visible in the center of the spots?', 'Black dots in spot centers', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'septoria-leaf-spot', 'Is the disease starting from the lower leaves after fruit begins to set?', 'Lower leaf onset after fruiting', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── spider-mites ────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'spider-mites', 'Do you see tiny yellow or white speckles (stippling) on the leaf surface?', 'Yellow/white stippling on leaves', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'spider-mites', 'Is there fine webbing visible on the underside of the leaves?', 'Fine webbing under leaves', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'spider-mites', 'Are the leaves becoming bronze or dusty-looking and drying out?', 'Bronze/dusty drying leaves', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── target-spot ─────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'target-spot', 'Do you see brown spots with concentric rings (target-board pattern) on the leaves?', 'Brown concentric ring spots', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'target-spot', 'Are the spots larger than 1 cm and sometimes merging together?', 'Large merging spots', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'target-spot', 'Are spots also appearing on stems and fruit?', 'Spots on stems and fruit', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── yellow-leaf-curl-virus ──────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'yellow-leaf-curl-virus', 'Are the leaves curling upward and becoming cupped?', 'Upward leaf curling/cupping', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'yellow-leaf-curl-virus', 'Is there noticeable yellowing along the leaf margins?', 'Yellowing at leaf margins', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'yellow-leaf-curl-virus', 'Is the plant stunted with reduced fruit production?', 'Stunted growth, reduced fruit', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'yellow-leaf-curl-virus', 'Have you noticed whiteflies on or around the plants?', 'Whitefly presence', 4)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── mosaic-virus ────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'mosaic-virus', 'Do the leaves show a mottled pattern of light and dark green areas?', 'Mottled light/dark green pattern', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'mosaic-virus', 'Are the leaves distorted, curled, or fern-like in appearance?', 'Distorted/curled/fern-like leaves', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'mosaic-virus', 'Is the plant showing stunted growth or reduced yield?', 'Stunted growth, reduced yield', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── healthy ─────────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'healthy', 'Do the leaves appear uniformly green without spots or discolouration?', 'Uniform green leaves', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'healthy', 'Is the plant growing vigorously with no signs of wilting?', 'Vigorous growth, no wilting', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (id, disease_slug, question_text, observable_symptom, display_order)
    VALUES (gen_random_uuid(), 'healthy', 'Are there no visible pests, webs, or mold on the plant?', 'No pests, webs, or mold', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

END $$;
