-- ============================================================================
-- Migration 005: Cultivation Tips
-- Creates the cultivation_tips table and seeds it with 4 science-backed
-- tomato cultivation best practices for the home screen.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cultivation_tips (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    crop            text NOT NULL DEFAULT 'tomato',
    title           text NOT NULL,
    body            text NOT NULL,
    icon_emoji      text NOT NULL DEFAULT '🌱',
    display_order   int NOT NULL DEFAULT 1
);

ALTER TABLE public.cultivation_tips ENABLE ROW LEVEL SECURITY;

-- ── Seed: 4 Best Practices ──────────────────────────────────────────────────

INSERT INTO public.cultivation_tips (crop, title, body, icon_emoji, display_order) VALUES
(
    'tomato',
    'Water at the Base',
    'Always water tomato plants at the base, not from above. Overhead watering wets the foliage, creating ideal conditions for fungal diseases like early blight and septoria leaf spot. Use drip irrigation or a soaker hose for best results. Water deeply in the morning so the soil surface dries during the day.',
    '💧',
    1
),
(
    'tomato',
    'Ensure Good Airflow',
    'Proper spacing and pruning are essential for disease prevention. Space plants at least 60–90 cm apart. Remove suckers and lower branches that touch the ground. Stake or cage plants to keep foliage off the soil. Good air circulation helps leaves dry quickly after rain or dew, reducing fungal infections.',
    '🌬️',
    2
),
(
    'tomato',
    'Inspect Leaves Regularly',
    'Scout your plants at least twice a week for early signs of disease or pest damage. Check both upper and lower leaf surfaces. Look for spots, discolouration, curling, or webbing. Early detection is key — catching a disease in its first few days makes treatment far more effective and can save your entire crop.',
    '🔍',
    3
),
(
    'tomato',
    'Practice Crop Rotation',
    'Never plant tomatoes (or other solanaceous crops like peppers, eggplant, or potatoes) in the same spot for consecutive seasons. Rotate with non-related crops on a 2–3 year cycle. This breaks disease cycles, reduces soil-borne pathogen buildup, and improves soil health and nutrient balance.',
    '🔄',
    4
)
ON CONFLICT DO NOTHING;
