-- ============================================================================
-- Migration 003: Disease Knowledge Base
-- Creates the disease_info table and seeds it with scientifically-backed
-- information for all 10 tomato model classes.
--
-- Sources: Cornell CALS, UF IFAS, UC Davis IPM, AVRDC, Penn State Extension
-- ============================================================================

-- Create table only if it doesn't already exist
CREATE TABLE IF NOT EXISTS public.disease_info (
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

-- Enable RLS on the table
ALTER TABLE public.disease_info ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Seed Data: All 10 Tomato Disease Classes
-- ============================================================================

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
