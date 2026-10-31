-- ============================================================================
-- FRESH INSTALL / CLEAN SLATE — Content Database (DESTRUCTIVE!)
--
-- Purpose: single-script rebuild for a database that only contains legacy v1
-- tables (profiles / crops / analyses / auth users) and NO content tables.
--
-- ⚠️  RUN ONLY AFTER CONFIRMING THE OLD DATA IS DISPOSABLE (owner confirmed:
--     legacy profiles/analyses data is "trash"). This script DROPS:
--       public.profiles, public.crops, public.analyses (+ their policies)
--       the handle_new_user() trigger/function on auth.users
--       any existing disease_info / symptom_questions / symptom_rules /
--       cultivation_tips tables
--     and then builds the FINAL content schema (007-baked) fresh.
--
-- Auth user accounts (auth.users) are deleted via the Dashboard
-- (Authentication → Users), NOT here — Supabase's own UI is safest.
--
-- Idempotent: safe to run again — it always rebuilds from scratch.
-- Not for use on a live/production data-bearing database!
-- ============================================================================

-- ════════════════════════════════════════════════════════════════════════════
-- PART 1 — DROP legacy v1 entries (user-approved cleanup)
-- ════════════════════════════════════════════════════════════════════════════

-- Stop hooking new users into profiles (auth removed from the app)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

-- Legacy v1 business tables (policies drop with their tables)
DROP TABLE IF EXISTS public.analyses CASCADE;
DROP TABLE IF EXISTS public.crops CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- Storage-bucket policies that referenced crop-images
DROP POLICY IF EXISTS "Users can upload their own crop images"  ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own crop images"    ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own crop images"  ON storage.objects;

-- ════════════════════════════════════════════════════════════════════════════
-- PART 2 — DROP any partial/old content tables (order-safe via CASCADE)
-- ════════════════════════════════════════════════════════════════════════════

DROP TABLE IF EXISTS public.symptom_rules    CASCADE;
DROP TABLE IF EXISTS public.symptom_questions CASCADE;
DROP TABLE IF EXISTS public.cultivation_tips  CASCADE;
DROP TABLE IF EXISTS public.disease_info      CASCADE;

-- ════════════════════════════════════════════════════════════════════════════
-- PART 3 — CREATE final content schema
--════════════════════════════════════════════════════════════════════════════

create table public.disease_info (
    slug          text PRIMARY KEY,
    crop          text NOT NULL DEFAULT 'tomato',
    display_name  text NOT NULL,
    description   text NOT NULL,
    symptoms      text NOT NULL,
    causes        text NOT NULL,
    prevention    text NOT NULL,
    management    text NOT NULL,
    expert_consultation text NOT NULL DEFAULT '',
    source_urls   text[] DEFAULT '{}',
    review_status text NOT NULL DEFAULT 'published'
        CHECK (review_status IN ('published', 'draft')),
    created_at    timestamptz DEFAULT now(),
    updated_at    timestamptz DEFAULT now()
);

create table public.symptom_questions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    disease_slug    text NOT NULL REFERENCES public.disease_info(slug) ON DELETE CASCADE,
    question_text   text NOT NULL,
    observable_symptom text NOT NULL,
    display_order   int NOT NULL DEFAULT 1,
    unique_key      text,                              -- e.g. 'early-blight-q1'
    is_active       boolean NOT NULL DEFAULT true,
    source_url      text,
    review_status   text NOT NULL DEFAULT 'published'
        CHECK (review_status IN ('published', 'draft')),
    created_at      timestamptz DEFAULT now()
);

create table public.symptom_rules (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id     uuid NOT NULL REFERENCES public.symptom_questions(id) ON DELETE CASCADE,
    answer          text NOT NULL CHECK (answer IN ('yes', 'no', 'not_sure')),
    evidence_type   text NOT NULL
        CHECK (evidence_type IN ('supporting', 'conflicting', 'insufficient')),
    weight          real NOT NULL DEFAULT 1.0,
    explanation     text
);

create table public.cultivation_tips (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    crop            text NOT NULL DEFAULT 'tomato',
    title           text NOT NULL,
    body            text NOT NULL,
    icon_emoji      text NOT NULL DEFAULT '🌱',
    display_order   int NOT NULL DEFAULT 1,
    review_status   text NOT NULL DEFAULT 'published'
        CHECK (review_status IN ('published', 'draft')),
    source_url      text,
    created_at      timestamptz DEFAULT now()
);

-- Indexes (from migration 007)
CREATE UNIQUE INDEX symptom_questions_unique_key_uidx
  ON public.symptom_questions (unique_key) WHERE unique_key IS NOT NULL;

CREATE INDEX symptom_questions_slug_order_idx
  ON public.symptom_questions (disease_slug, display_order)
  WHERE is_active = true AND review_status = 'published';

CREATE INDEX cultivation_tips_crop_order_idx
  ON public.cultivation_tips (crop, display_order);

-- ════════════════════════════════════════════════════════════════════════════
-- PART 4 — ROW LEVEL SECURITY (read-only for the public anon key)
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.disease_info       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.symptom_questions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.symptom_rules      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cultivation_tips   ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read on disease_info"
  ON public.disease_info FOR SELECT
  TO anon, authenticated
  USING (review_status = 'published');

CREATE POLICY "Allow public read on symptom_questions"
  ON public.symptom_questions FOR SELECT
  TO anon, authenticated
  USING (is_active = true AND review_status = 'published');

CREATE POLICY "Allow public read on symptom_rules"
  ON public.symptom_rules FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow public read on cultivation_tips"
  ON public.cultivation_tips FOR SELECT
  TO anon, authenticated
  USING (review_status = 'published');

-- ════════════════════════════════════════════════════════════════════════════
-- PART 5 — SEED: 10 tomato diseases (kebab-case slugs)
-- Sources: Cornell CALS, UF IFAS, UC Davis IPM, AVRDC, Penn State Extension
-- ════════════════════════════════════════════════════════════════════════════

INSERT INTO public.disease_info (slug, crop, display_name, description, symptoms, causes, prevention, management, expert_consultation, source_urls)
VALUES
(
    'bacterial-spot',
    'tomato',
    'Bacterial Spot',
    'Bacterial spot is caused by several species of Xanthomonas and is one of the most devastating diseases of tomatoes grown in warm, moist environments. It affects leaves, stems, and fruit, causing significant yield losses.',
    'Small, water-soaked, circular spots on leaves that turn dark brown to black. Spots may have a yellow halo. Severely affected leaves turn yellow and drop. Fruit develops raised, scab-like spots.',
    'Caused by Xanthomonas bacteria (X. vesicatoria, X. euvesicatoria, X. gardneri, X. perforans). Spread through contaminated seed, transplants, wind-driven rain, and overhead irrigation. Thrives in warm (24–30°C), humid conditions.',
    'Use certified disease-free seed and transplants. Apply copper-based bactericides preventively. Avoid overhead irrigation. Practice crop rotation (2–3 year cycle). Remove and destroy infected plant debris. Sanitise tools between plants.',
    'Apply copper hydroxide or copper sulfate sprays at first sign of disease. Combine copper with mancozeb for better efficacy. Remove heavily infected plants. Ensure good air circulation. Avoid working in fields when foliage is wet.',
    'If spots spread rapidly despite copper applications, or if fruit lesions are extensive, consult your nearest Krishi Vigyan Kendra (KVK) or agricultural extension officer for bacterial strain identification and targeted management.',
    ARRAY['https://cals.cornell.edu/bacterial-spot-tomato', 'https://edis.ifas.ufl.edu/pp121', 'https://extension.psu.edu/bacterial-spot-of-tomato']
),
(
    'early-blight',
    'tomato',
    'Early Blight',
    'Early blight, caused by the fungus Alternaria solani, is one of the most common foliar diseases of tomatoes worldwide. It typically begins on older, lower leaves and progresses upward, potentially causing significant defoliation and yield loss.',
    'Dark brown to black lesions with distinctive concentric rings (target-like or bull''s-eye pattern) on lower/older leaves. Yellow chlorotic halos around lesions. Progressive defoliation from bottom upward. Stem lesions appear as dark, sunken cankers. Fruit develops leathery, dark spots near the stem end.',
    'Caused by the fungus Alternaria solani. Survives in infected plant debris and soil. Favoured by warm temperatures (24–29°C), high humidity, and heavy dew. Spread by wind, rain splash, and contaminated tools. Stressed or poorly nourished plants are more susceptible.',
    'Practice 2–3 year crop rotation with non-solanaceous crops. Use resistant or tolerant varieties. Mulch around plants to prevent soil splash. Ensure adequate spacing for air circulation. Stake or cage plants. Apply balanced fertilisation (especially calcium). Remove lower leaves touching the soil.',
    'Apply fungicides (chlorothalonil, mancozeb, or azoxystrobin) preventively or at first symptoms. Remove and destroy infected leaves. Improve air circulation by pruning. Maintain consistent watering at the base. Apply potassium bicarbonate for organic management.',
    'If defoliation exceeds 30% despite fungicide applications, consult an agricultural pathologist for resistance testing and alternative fungicide recommendations.',
    ARRAY['https://cals.cornell.edu/early-blight-tomato', 'https://ipm.ucdavis.edu/PMG/r783101011.html', 'https://extension.psu.edu/early-blight-of-tomato']
),
(
    'late-blight',
    'tomato',
    'Late Blight',
    'Late blight, caused by the oomycete Phytophthora infestans, is the most destructive tomato disease and was responsible for the Irish Potato Famine. It can destroy entire fields within days under favourable conditions.',
    'Large, irregularly shaped, water-soaked, greenish-black lesions on leaves. White cottony mold (sporangia) visible on leaf undersides in humid conditions. Stems develop dark brown to black lesions. Fruit shows firm, dark, greasy-looking spots. Entire plant can collapse rapidly.',
    'Caused by the oomycete Phytophthora infestans. Thrives in cool (10–25°C), wet conditions with high humidity. Spread by wind-carried spores over long distances. Can survive on infected potato tubers, volunteer plants, and plant debris.',
    'Plant resistant varieties when available. Destroy volunteer tomato and potato plants. Ensure good air circulation and drainage. Avoid overhead irrigation. Monitor weather forecasts for blight-favourable conditions. Apply preventive fungicides during high-risk periods.',
    'Apply systemic fungicides (metalaxyl/mefenoxam) or contact fungicides (chlorothalonil, mancozeb) immediately at first sign. Remove and destroy all infected plant material (do not compost). In severe cases, remove entire plants. Copper-based fungicides are effective for organic growers.',
    'Late blight is a community disease — report outbreaks immediately to your local agricultural extension service. A single infected field can produce millions of spores that spread to neighbouring farms.',
    ARRAY['https://cals.cornell.edu/late-blight', 'https://ipm.ucdavis.edu/PMG/r783101111.html', 'https://edis.ifas.ufl.edu/pp104']
),
(
    'leaf-mold',
    'tomato',
    'Leaf Mold',
    'Leaf mold is caused by the fungus Passalora fulva (formerly Cladosporium fulvum) and primarily affects tomatoes grown in greenhouses or high-tunnel environments with poor ventilation and high humidity.',
    'Pale green to yellowish, diffuse spots on upper leaf surfaces. Olive-green to brown velvety mold growth on the corresponding lower leaf surfaces. Affected leaves curl, wither, and drop. In severe cases, blossoms and fruit can also be infected.',
    'Caused by the fungus Passalora fulva. Favoured by high relative humidity (>85%) and moderate temperatures (22–24°C). Common in greenhouses, high tunnels, and densely planted fields. Spores are easily spread by air currents, water, tools, and clothing.',
    'Improve greenhouse ventilation and air circulation. Reduce humidity below 85% using fans or vents. Space plants adequately. Avoid leaf wetness by watering at the base early in the day. Use resistant varieties (carrying Cf genes). Sanitise greenhouse structures between seasons.',
    'Remove and destroy infected leaves immediately. Apply fungicides (chlorothalonil or copper-based) preventively in high-risk environments. Increase ventilation and reduce humidity. For organic growers, neem oil or potassium bicarbonate sprays can help.',
    'If leaf mold persists despite environmental management, the fungal strain may have overcome your variety''s resistance genes. Consult a plant pathologist for race identification.',
    ARRAY['https://extension.psu.edu/leaf-mold-of-tomato', 'https://cals.cornell.edu/leaf-mold-tomato', 'https://edis.ifas.ufl.edu/pp154']
),
(
    'septoria-leaf-spot',
    'tomato',
    'Septoria Leaf Spot',
    'Septoria leaf spot, caused by the fungus Septoria lycopersici, is one of the most common and destructive foliar diseases of tomatoes in warm, humid regions. It primarily affects foliage and can cause severe defoliation.',
    'Numerous small (2–3 mm), circular spots with dark brown margins and tan to gray centers on lower leaves. Tiny black dots (pycnidia — fruiting bodies of the fungus) visible in the center of spots. Heavily infected leaves turn yellow and fall off. Disease progresses from lower to upper leaves.',
    'Caused by the fungus Septoria lycopersici. Survives on infected plant debris in soil. Spread by water splash, wind, insects, and contaminated tools. Favoured by warm (20–25°C), wet, humid conditions. Often appears after fruit set.',
    'Practice crop rotation (minimum 2 years away from solanaceous crops). Remove and destroy crop debris after harvest. Mulch around plants to prevent soil splash. Stake or cage plants for air circulation. Avoid overhead irrigation. Use disease-free transplants.',
    'Apply fungicides (chlorothalonil, mancozeb, or copper-based) at first sign of disease. Remove severely infected lower leaves. Maintain weed-free fields. Ensure adequate plant spacing. For organic management, apply copper sprays or Bacillus subtilis.',
    'If the disease appears very early in the season or fails to respond to standard fungicides, consult your extension pathologist — fungicide-resistant strains have been documented.',
    ARRAY['https://cals.cornell.edu/septoria-leaf-spot-tomato', 'https://ipm.ucdavis.edu/PMG/r783101311.html', 'https://extension.psu.edu/septoria-leaf-spot-of-tomato']
),
(
    'spider-mites',
    'tomato',
    'Spider Mites (Two-Spotted Spider Mite)',
    'Two-spotted spider mites (Tetranychus urticae) are tiny arachnid pests that feed on plant cell contents, causing stippling, bronzing, and potentially severe defoliation in tomatoes, especially during hot, dry conditions.',
    'Fine yellow or white stippling (tiny dots) on upper leaf surfaces from mite feeding. Leaves turn bronze, yellow, or dusty. Fine silky webbing on leaf undersides and between leaves. Severe infestations cause leaf curling, drying, and drop. Tiny (0.4 mm) mites visible with a hand lens.',
    'Two-spotted spider mites (Tetranychus urticae) thrive in hot (>27°C), dry conditions. Populations explode when natural predators are eliminated by broad-spectrum insecticides. Spread by wind, infested transplants, and worker clothing. Dusty conditions worsen infestations.',
    'Monitor plants regularly with a hand lens, especially during hot dry weather. Avoid broad-spectrum insecticides that kill beneficial predatory mites. Maintain adequate irrigation to prevent plant stress. Control dust on field edges. Introduce or conserve natural predators (Phytoseiulus persimilis).',
    'Release predatory mites (Phytoseiulus persimilis) for biological control. Apply miticides (abamectin, spiromesifen, or bifenazate) targeting mites specifically. Use horticultural oil or insecticidal soap for organic control. Spray leaf undersides thoroughly. Rotate miticide classes to prevent resistance.',
    'Spider mite populations can develop resistance to miticides rapidly. If populations are not declining after treatment, consult an entomologist for resistance management strategies.',
    ARRAY['https://ipm.ucdavis.edu/PMG/r783301211.html', 'https://edis.ifas.ufl.edu/in307', 'https://extension.psu.edu/spider-mites-on-tomatoes']
),
(
    'target-spot',
    'tomato',
    'Target Spot',
    'Target spot, caused by the fungus Corynespora cassiicola, produces characteristic brown lesions with concentric rings on tomato leaves, stems, and fruit. It can cause significant defoliation and yield loss in warm, humid conditions.',
    'Brown circular to irregularly shaped spots with concentric rings (target-board pattern) on leaves. Spots often larger than 1 cm and may coalesce. Lower leaves affected first. Dark, slightly sunken spots on stems. Fruit develops small, round, slightly depressed spots.',
    'Caused by the fungus Corynespora cassiicola. Survives on infected plant debris and in soil. Favoured by warm (20–32°C) and humid conditions. Spread by wind, rain splash, and contaminated tools. Can infect a wide range of host plants.',
    'Practice crop rotation with non-host crops. Remove and destroy infected plant residues. Ensure good air circulation through proper spacing and staking. Avoid overhead irrigation. Use mulch to reduce soil splash. Apply balanced fertilisation.',
    'Apply fungicides (azoxystrobin, difenoconazole, or chlorothalonil) preventively or at first symptoms. Remove heavily infected lower leaves. Maintain proper plant nutrition. Rotate fungicide mode-of-action groups to prevent resistance.',
    'If target spot lesions are increasing despite fungicide applications, consult an extension plant pathologist. Fungicide resistance in Corynespora cassiicola has been increasingly reported.',
    ARRAY['https://edis.ifas.ufl.edu/pp280', 'https://cals.cornell.edu/target-spot-tomato', 'https://extension.psu.edu/target-spot-of-tomato']
),
(
    'yellow-leaf-curl-virus',
    'tomato',
    'Tomato Yellow Leaf Curl Virus (TYLCV)',
    'Tomato Yellow Leaf Curl Virus (TYLCV) is a devastating viral disease transmitted by the silverleaf whitefly (Bemisia tabaci). It causes severe stunting and yield loss, with no cure once a plant is infected.',
    'Severe upward curling and cupping of leaves. Pronounced yellowing of leaf margins and interveinal areas. Stunted, bushy plant growth. Reduced flower and fruit production. Leaves become thick and leathery. Young plants may be completely stunted.',
    'Caused by Tomato Yellow Leaf Curl Virus (family Geminiviridae). Transmitted by the silverleaf whitefly (Bemisia tabaci). The virus replicates in the whitefly and can be transmitted for the insect''s lifetime. Not mechanically transmitted or seed-borne.',
    'Use TYLCV-resistant varieties (carrying Ty-1 to Ty-6 genes). Control whitefly populations using yellow sticky traps, reflective mulches, and insect-proof netting. Remove and destroy infected plants immediately. Maintain a crop-free period to break the virus cycle. Use virus-free transplants.',
    'No cure exists for infected plants — remove and destroy them immediately. Focus on whitefly vector control: apply systemic insecticides (imidacloprid, thiamethoxam) to transplants, use neonicotinoid-free rotational chemistries during the season. Use UV-reflective mulch to repel whiteflies.',
    'TYLCV management is primarily about whitefly control and resistant varieties. Consult your regional extension virologist for locally adapted resistant varieties and integrated pest management programs.',
    ARRAY['https://edis.ifas.ufl.edu/pp132', 'https://avrdc.org/tylcv', 'https://ipm.ucdavis.edu/PMG/r783101711.html']
),
(
    'mosaic-virus',
    'tomato',
    'Tomato Mosaic Virus (ToMV)',
    'Tomato mosaic virus (ToMV) is a highly stable and infectious tobamovirus that can cause mottling, leaf distortion, and yield reduction. It is easily spread mechanically and can persist on surfaces and in soil for extended periods.',
    'Light and dark green mottled (mosaic) pattern on leaves. Leaf distortion, curling, and fern-like appearance (shoestring leaves in severe cases). Stunted plant growth. Uneven fruit ripening with yellow blotches (internal browning). Reduced fruit size and yield.',
    'Caused by Tomato mosaic virus (ToMV, genus Tobamovirus). Extremely stable — survives on dry plant surfaces, seeds, soil, and tools for months to years. Easily transmitted mechanically by hands, tools, and clothing. Also seed-borne. Tobacco products can harbour the related TMV.',
    'Use TMV/ToMV-resistant varieties (carrying Tm-2² resistance gene). Use certified virus-free seed. Wash hands with soap and water or milk (20% skim milk solution) before handling plants. Sanitise tools with 10% trisodium phosphate. Do not use tobacco products near plants. Remove and destroy infected plants.',
    'No chemical cure exists. Remove infected plants immediately. Sanitise all tools and hands. Milk dips (1 part skim milk to 4 parts water) inactivate the virus on hands. Apply resistance-based management through appropriate variety selection.',
    'If mosaic symptoms appear in resistant varieties, a resistance-breaking strain may be present. Contact a plant virology laboratory for strain identification.',
    ARRAY['https://cals.cornell.edu/tomato-mosaic-virus', 'https://extension.psu.edu/tomato-mosaic-virus', 'https://ipm.ucdavis.edu/PMG/r783100911.html']
),
(
    'healthy',
    'tomato',
    'Healthy Tomato',
    'Your tomato plant appears healthy with no visible signs of disease. Maintaining plant health through proper cultural practices is the best defence against future disease problems.',
    'Uniformly green leaves without spots, lesions, or discolouration. Vigorous upright growth. Normal flower and fruit development. No visible pests, webs, or mold. Strong stem structure.',
    'N/A — No disease detected.',
    'Continue good cultural practices: proper watering at the base (avoid wetting foliage), adequate spacing for air circulation, balanced fertilisation, regular scouting for early signs of disease or pests, crop rotation, and removal of plant debris at season end.',
    'Maintain your current management practices. Continue regular monitoring. Apply preventive measures during high-risk weather periods (warm, humid, rainy). Keep the growing area clean and weed-free.',
    'Even healthy plants benefit from periodic consultation with agricultural extension officers. Consider soil testing annually to maintain optimal nutrition.',
    ARRAY['https://extension.psu.edu/tomato-production', 'https://edis.ifas.ufl.edu/hs739']
)
ON CONFLICT (slug) DO NOTHING;

-- ════════════════════════════════════════════════════════════════════════════
-- PART 6 — SEED: symptom questions (3–4 per disease) + rules (3 per question)
--════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
    q_id uuid;
BEGIN

    -- ── bacterial-spot ──────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('bacterial-spot', 'Do you see small, dark, water-soaked spots on the leaves?', 'Small dark water-soaked lesions', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('bacterial-spot', 'Are the spots irregularly shaped with yellow halos?', 'Irregular spots with yellow halos', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('bacterial-spot', 'Are similar spots also appearing on stems or fruit?', 'Spots on stems and fruit', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── early-blight ────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('early-blight', 'Do you see dark brown concentric rings (target-like pattern) on lower leaves?', 'Concentric ring lesions on lower leaves', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('early-blight', 'Are the affected leaves turning yellow around the spots?', 'Yellowing around lesions', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('early-blight', 'Is the disease starting from the oldest (bottom) leaves and moving upward?', 'Bottom-up disease progression', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── late-blight ─────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('late-blight', 'Do you see large, irregularly shaped, water-soaked, greenish-black lesions?', 'Large water-soaked dark lesions', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('late-blight', 'Is there a white fuzzy mold visible on the underside of the leaves?', 'White mold on leaf underside', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('late-blight', 'Are the affected areas spreading rapidly, especially in cool wet weather?', 'Rapid spread in cool wet conditions', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── leaf-mold ───────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('leaf-mold', 'Do you see pale green or yellowish spots on the upper leaf surface?', 'Pale green/yellow upper leaf spots', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('leaf-mold', 'Is there a velvety olive-green to brown mold on the underside of the leaves?', 'Velvety mold on leaf underside', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('leaf-mold', 'Are the plants in a humid, poorly ventilated environment (e.g., greenhouse)?', 'Humid/poorly ventilated environment', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── septoria-leaf-spot ──────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('septoria-leaf-spot', 'Do you see many small circular spots with dark borders and tan/gray centers?', 'Small circular spots with dark borders', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('septoria-leaf-spot', 'Are tiny black dots (pycnidia) visible in the center of the spots?', 'Black dots in spot centers', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('septoria-leaf-spot', 'Is the disease starting from the lower leaves after fruit begins to set?', 'Lower leaf onset after fruiting', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── spider-mites ────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('spider-mites', 'Do you see tiny yellow or white speckles (stippling) on the leaf surface?', 'Yellow/white stippling on leaves', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('spider-mites', 'Is there fine webbing visible on the underside of the leaves?', 'Fine webbing under leaves', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('spider-mites', 'Are the leaves becoming bronze or dusty-looking and drying out?', 'Bronze/dusty drying leaves', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── target-spot ─────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('target-spot', 'Do you see brown spots with concentric rings (target-board pattern) on the leaves?', 'Brown concentric ring spots', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('target-spot', 'Are the spots larger than 1 cm and sometimes merging together?', 'Large merging spots', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('target-spot', 'Are spots also appearing on stems and fruit?', 'Spots on stems and fruit', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── yellow-leaf-curl-virus ──────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('yellow-leaf-curl-virus', 'Are the leaves curling upward and becoming cupped?', 'Upward leaf curling/cupping', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('yellow-leaf-curl-virus', 'Is there noticeable yellowing along the leaf margins?', 'Yellowing at leaf margins', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('yellow-leaf-curl-virus', 'Is the plant stunted with reduced fruit production?', 'Stunted growth, reduced fruit', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('yellow-leaf-curl-virus', 'Have you noticed whiteflies on or around the plants?', 'Whitefly presence', 4)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── mosaic-virus ────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('mosaic-virus', 'Do the leaves show a mottled pattern of light and dark green areas?', 'Mottled light/dark green pattern', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('mosaic-virus', 'Are the leaves distorted, curled, or fern-like in appearance?', 'Distorted/curled/fern-like leaves', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('mosaic-virus', 'Is the plant showing stunted growth or reduced yield?', 'Stunted growth, reduced yield', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    -- ── healthy ─────────────────────────────────────────────────────────
    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('healthy', 'Do the leaves appear uniformly green without spots or discolouration?', 'Uniform green leaves', 1)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('healthy', 'Is the plant growing vigorously with no signs of wilting?', 'Vigorous growth, no wilting', 2)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

    INSERT INTO public.symptom_questions (disease_slug, question_text, observable_symptom, display_order)
    VALUES ('healthy', 'Are there no visible pests, webs, or mold on the plant?', 'No pests, webs, or mold', 3)
    RETURNING id INTO q_id;
    INSERT INTO public.symptom_rules (question_id, answer, evidence_type, weight) VALUES
        (q_id, 'yes', 'supporting', 1.0), (q_id, 'no', 'conflicting', 0.8), (q_id, 'not_sure', 'insufficient', 0.3);

END $$;

-- Backfill deterministic unique keys + rule explanations (from migration 007)

UPDATE public.symptom_questions
   SET unique_key = disease_slug || '-q' || display_order
 WHERE unique_key IS NULL;

UPDATE public.symptom_rules r
   SET explanation = CASE r.evidence_type
       WHEN 'supporting'  THEN 'The observed symptom is consistent with this disease.'
       WHEN 'conflicting' THEN 'The absence of this symptom argues against this disease.'
       ELSE 'You are unsure — this observation carries no weight either way.'
     END
  FROM public.symptom_questions q
 WHERE r.question_id = q.id
   AND (r.explanation IS NULL OR r.explanation = '');

-- ════════════════════════════════════════════════════════════════════════════
-- PART 7 — SEED: 4 cultivation tips (Home screen)
-- ════════════════════════════════════════════════════════════════════════════

INSERT INTO public.cultivation_tips (crop, title, body, icon_emoji, display_order) VALUES
('tomato', 'Water at the Base',
 'Always water tomato plants at the base, not from above. Overhead watering wets the foliage, creating ideal conditions for fungal diseases like early blight and septoria leaf spot. Use drip irrigation or a soaker hose for best results. Water deeply in the morning so the soil surface dries during the day.',
 '💧', 1),
('tomato', 'Ensure Good Airflow',
 'Proper spacing and pruning are essential for disease prevention. Space plants at least 60–90 cm apart. Remove suckers and lower branches that touch the ground. Stake or cage plants to keep foliage off the soil. Good air circulation helps leaves dry quickly after rain or dew, reducing fungal infections.',
 '🌬️', 2),
('tomato', 'Inspect Leaves Regularly',
 'Scout your plants at least twice a week for early signs of disease or pest damage. Check both upper and lower leaf surfaces. Look for spots, discolouration, curling, or webbing. Early detection is key — catching a disease in its first few days makes treatment far more effective and can save your entire crop.',
 '🔍', 3),
('tomato', 'Practice Crop Rotation',
 'Never plant tomatoes (or other solanaceous crops like peppers, eggplant, or potatoes) in the same spot for consecutive seasons. Rotate with non-related crops on a 2–3 year cycle. This breaks disease cycles, reduces soil-borne pathogen buildup, and improves soil health and nutrient balance.',
 '🔄', 4)
ON CONFLICT DO NOTHING;

-- ════════════════════════════════════════════════════════════════════════════
-- PART 8 — VERIFY (results appear in the editor output panel)
-- ════════════════════════════════════════════════════════════════════════════

SELECT 'diseases'            AS table_name, count(*) AS rows FROM public.disease_info
UNION ALL
SELECT 'questions', count(*) FROM public.symptom_questions
UNION ALL
SELECT 'rules',    count(*)  FROM public.symptom_rules
UNION ALL
SELECT 'tips',     count(*)  FROM public.cultivation_tips;

SELECT slug, display_name, review_status FROM public.disease_info ORDER BY slug;
-- Expected: 10 diseases · 31 questions · 93 rules · 4 tips
-- questions/rules slugs match the valid kebab-case list.
