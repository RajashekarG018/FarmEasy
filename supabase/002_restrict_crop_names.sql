-- =============================================================================
-- FarmEasy — Migration 002: Restrict crop_name to Tomato and Paddy only
-- Removes out-of-scope crops (Chilli/Pepper, Potato, Coffee) and adds
-- a CHECK constraint so only supported crops can be inserted going forward.
-- =============================================================================

-- 1. Delete crops rows for unsupported crop names.
--    The analyses.crop_id FK has ON DELETE SET NULL, so analysis history
--    is preserved (crop_id becomes NULL rather than losing the row).
DELETE FROM public.crops
WHERE lower(crop_name) IN (
  'chilli', 'chili', 'pepper', 'pepper / chilli', 'pepper / chili',
  'potato',
  'coffee'
);

-- 2. Normalise remaining crop_name values to canonical form.
UPDATE public.crops SET crop_name = 'Tomato'
WHERE lower(crop_name) = 'tomato' AND crop_name <> 'Tomato';

UPDATE public.crops SET crop_name = 'Paddy'
WHERE lower(crop_name) IN ('paddy', 'paddy / rice', 'rice')
  AND crop_name NOT IN ('Paddy');

-- 3. Add a CHECK constraint to prevent future unsupported crop names.
ALTER TABLE public.crops
  ADD CONSTRAINT crops_supported_crop_name
  CHECK (lower(crop_name) IN ('tomato', 'paddy'));
