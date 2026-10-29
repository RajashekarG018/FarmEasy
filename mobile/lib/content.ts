/**
 * Content loader — dynamic data from Supabase with a bundled fallback pack.
 *
 * Spec (§5): disease information is maintained in the Supabase Dashboard and
 * fetched by stable slug. When content is missing/unpublished the UI shows an
 * explicit "information unavailable" state instead of inventing facts — the
 * bundled pack below is a REVIEWED offline pack (same curated sources), served
 * only when the content database cannot be reached.
 */

import { supabase } from '@/lib/supabase';

export interface DiseaseInfo {
  slug: string;
  display_name: string;
  description: string;
  symptoms: string;
  causes: string;
  prevention: string;
  management: string;
  expert_consultation?: string;
  source_urls?: string[];
  is_fallback?: boolean;
}

export interface CultivationTip {
  id: string;
  title: string;
  body: string;
  icon_emoji: string;
  display_order: number;
  is_fallback?: boolean;
}

// ── Bundled reviewed tips (matches spec §Home wording) ───────────────────────
// These mirror the seeded rows in supabase/005_cultivation_tips.sql.
export const FALLBACK_TIPS: CultivationTip[] = [
  {
    id: 'tip-water',
    title: 'Water at the Base',
    body: 'Direct water towards the soil to help keep leaves dry — overhead watering encourages fungal disease.',
    icon_emoji: '💧',
    display_order: 1,
    is_fallback: true,
  },
  {
    id: 'tip-airflow',
    title: 'Maintain Airflow',
    body: 'Support plants and provide adequate spacing so air can circulate and leaves dry quickly.',
    icon_emoji: '🌬️',
    display_order: 2,
    is_fallback: true,
  },
  {
    id: 'tip-inspect',
    title: 'Inspect Regularly',
    body: 'Look for unusual spots, yellowing or wilting on both sides of leaves, at least twice a week.',
    icon_emoji: '🔍',
    display_order: 3,
    is_fallback: true,
  },
  {
    id: 'tip-rotate',
    title: 'Rotate and Keep Clean',
    body: 'Rotate crops on a 2–3 year cycle and remove diseased plant debris after each season.',
    icon_emoji: '🔄',
    display_order: 4,
    is_fallback: true,
  },
];

// ── Bundled reviewed disease info (offline pack; kebab-case slugs) ───────────
// Curated from university extension sources — same as the Supabase seeds.
export const FALLBACK_DISEASE_INFO: Record<string, Omit<DiseaseInfo, 'slug' | 'is_fallback'>> = {
  'early-blight': {
    display_name: 'Early Blight',
    description: 'A common fungal disease caused by Alternaria solani affecting foliage, stems, and fruit of tomatoes.',
    symptoms: 'Dark brown lesions with concentric rings on lower leaves, surrounded by yellow. Spreads upward; stem cankers; fruit spots near the stem end.',
    causes: 'Fungus surviving in plant debris and soil; favours warm (24–29°C), humid weather and stressed plants.',
    prevention: 'Space plants 60–90 cm apart for airflow. Mulch to prevent rain splash. Rotate away from tomato/pepper crops for 2–3 years.',
    management: 'Remove and destroy infected lower leaves. Apply copper or chlorothalonil as labelled. Water at the base, never overhead.',
    expert_consultation: 'If defoliation exceeds about 30% despite treatment, consult your nearest KVK or extension officer.',
    source_urls: ['https://extension.psu.edu/early-blight-of-tomato', 'https://ipm.ucanr.edu/PMG/r783101011.html'],
  },
  'late-blight': {
    display_name: 'Late Blight',
    description: 'A devastating oomycete infection (Phytophthora infestans) that spreads rapidly in cool, wet weather.',
    symptoms: 'Large, water-soaked, greenish-black lesions; white fuzzy mold under leaves; fruit greasy spots; rapid collapse.',
    causes: 'Wind-carried Phytophthora spores thriving at 10–25°C in wet weather; survives on volunteer plants and debris.',
    prevention: 'Plant disease-free transplants. Water only at the base early in the day. Ensure wide spacing so leaves dry quickly.',
    management: 'Immediately remove and destroy affected foliage or entire plants in sealed bags. Apply protective copper or systemic fungicides. Alert neighbouring growers.',
    expert_consultation: 'Late blight is a community disease — report outbreaks to your local agricultural extension service immediately.',
    source_urls: ['https://cals.cornell.edu/late-blight', 'https://edis.ifas.ufl.edu/pp104'],
  },
  'bacterial-spot': {
    display_name: 'Bacterial Spot',
    description: 'Caused by Xanthomonas species, producing small dark water-soaked spots with yellow halos.',
    symptoms: 'Small dark water-soaked leaf spots turning brown-black with thin yellow halos; scabby raised blisters on fruit.',
    causes: 'Xanthomonas bacteria spread on contaminated seed, splashing rain and overhead irrigation in warm, humid conditions.',
    prevention: 'Use certified disease-free seed and transplants. Avoid overhead irrigation. Practice a 2-year rotation, away from peppers.',
    management: 'Apply fixed copper sprays combined with mancozeb for increased efficacy. Avoid handling plants when wet. Disinfect tools.',
    expert_consultation: 'If spots spread rapidly despite sprays or fruit lesions are extensive, consult KVK for strain identification.',
    source_urls: ['https://extension.psu.edu/bacterial-spot-of-tomato', 'https://edis.ifas.ufl.edu/vh054'],
  },
  'leaf-mold': {
    display_name: 'Leaf Mold',
    description: 'A fungal disease (Passalora fulva) thriving in high humidity (>85%), common in greenhouses and tunnels.',
    symptoms: 'Pale green/yellow spots on the upper leaf surface and olive-green velvety mold on the matching underside.',
    causes: 'Fungus favoured by >85% humidity at moderate temperatures; spreads by air currents, water, tools and clothing.',
    prevention: 'Ventilate well and keep humidity below 80%. Use drip irrigation. Choose resistant varieties.',
    management: 'Improve cross-ventilation immediately. Prune lower leaves for airflow. Apply copper hydroxide as labelled.',
    expert_consultation: 'If mold persists despite ventilation control, consult a plant pathologist for strain identification.',
    source_urls: ['https://extension.psu.edu/leaf-mold-of-tomato'],
  },
  'septoria-leaf-spot': {
    display_name: 'Septoria Leaf Spot',
    description: 'A destructive foliar fungal disease (Septoria lycopersici) causing circular tan spots with dark rims.',
    symptoms: 'Many small circular spots with dark borders and grey-tan centers; tiny black dots (pycnidia) inside; moves upward.',
    causes: 'Fungus surviving on debris; spread by splashing water in warm, wet conditions, often after fruit set.',
    prevention: 'Mulch under plants. Avoid working among wet plants. Rotate 2–3 years away from solanaceous crops.',
    management: 'Prune out infected lower leaves promptly. Apply copper at labelled intervals in wet periods. Clear debris at season end.',
    expert_consultation: 'If disease appears very early or ignores fungicides, consult your extension officer (resistant strains occur).',
    source_urls: ['https://extension.psu.edu/septoria-leaf-spot-of-tomato'],
  },
  'spider-mites': {
    display_name: 'Two-Spotted Spider Mite',
    description: 'Tiny arachnids that suck plant cell sap, producing fine yellow stippling and webbing.',
    symptoms: 'Fine yellow/white stippling on leaves; bronze dusty look; fine silky webbing below leaves in bad cases.',
    causes: 'Mites thrive in hot, dry weather and boom when broad-spectrum sprays kill their natural predators.',
    prevention: 'Keep plants watered (stressed plants attract mites). Avoid broad-spectrum insecticides. Control dust on borders.',
    management: 'Spray leaf undersides with insecticidal soap or neem oil and strong water jets; consider predatory mites.',
    expert_consultation: 'Populations resist miticides quickly — seek advice from an entomologist if not declining after treatment.',
    source_urls: ['https://ipm.ucanr.edu/PMG/r783300111.html'],
  },
  'target-spot': {
    display_name: 'Target Spot',
    description: 'A fungal leaf and fruit disease (Corynespora cassiicola) creating target-like concentric rings.',
    symptoms: 'Brown rings resembling a target board, often over 1 cm and merging; low leaves hit first; stem and fruit spots.',
    causes: 'Fungus surviving on stakes, crop debris and seed; favoured by warm, humid weather and overhead leaf wetness.',
    prevention: 'Clean seed, sanitize stakes, avoid overhead irrigation and rotate with non-host crops.',
    management: 'Apply protective fungicides per label (e.g. azoxystrobin, copper). Stake and prune for airflow; destroy heavily infected plants.',
    expert_consultation: 'If lesions increase despite sprays, consult an extension pathologist — resistant Corynespora is reported.',
    source_urls: ['https://edis.ifas.ufl.edu/pp280'],
  },
  'yellow-leaf-curl-virus': {
    display_name: 'Yellow Leaf Curl Virus',
    description: 'A devastating begomovirus transmitted by silverleaf whiteflies, causing stunted, yellow, cupped leaves.',
    symptoms: 'Leaves curl upward and cup; margins yellow; stunted bushy plants; flowers drop and fruit set is poor.',
    causes: 'Virus spread by whiteflies (Bemisia tabaci); no cure once infected; not seed- or mechanically spread.',
    prevention: 'Use resistant varieties and insect-proof netting in nurseries. Keep whiteflies down with sticky traps. Keep borders weed-free.',
    management: 'Remove and destroy infected plants immediately. Focus on whitefly control; yellow sticky traps help monitoring.',
    expert_consultation: 'Management is all about whitefly control and resistant varieties — consult your extension virologist.',
    source_urls: ['https://ipm.ucanr.edu/PMG/r783102311.html', 'https://edis.ifas.ufl.edu/in186'],
  },
  'mosaic-virus': {
    display_name: 'Tomato Mosaic Virus',
    description: 'A highly contagious virus causing mottled leaves, blistering, and stunting; spreads on hands and tools.',
    symptoms: 'Light/dark green mottling; leaves may be distorted or shoestring-shaped; uneven fruit ripening.',
    causes: 'Extremely stable virus persisting on hands, tools, soil and seed; tobacco products can carry it.',
    prevention: 'Plant TMV/ToMV-resistant varieties. Use certified seed. Do not use tobacco near plants. Disinfect tools.',
    management: 'Remove infected plants immediately. Wash hands; disinfect stakes and tools. No chemical cure exists.',
    expert_consultation: 'If symptoms appear on resistant varieties, contact a plant virology lab for strain identification.',
    source_urls: ['https://ipm.ucanr.edu/PMG/r783101811.html'],
  },
  healthy: {
    display_name: 'Healthy Tomato',
    description: 'No disease detected — the leaf appears healthy.',
    symptoms: 'Uniformly green leaves without spots, curling or discolouration; vigorous growth.',
    causes: 'Not applicable — no disease detected.',
    prevention: 'Keep watering at the base, mulching, spacing, and scouting weekly.',
    management: 'Maintain good practices. Keep scouting — a healthy scan today does not guarantee a disease-free field tomorrow.',
    expert_consultation: 'A periodic review with your local extension officer is still valuable for soil and nutrition.',
    source_urls: ['https://extension.psu.edu/growing-tomatoes-in-the-home-garden'],
  },
};

// ── Fetchers ─────────────────────────────────────────────────────────────────

/** Fetch published disease info by stable kebab-case slug. Falls back to the
 *  bundled pack; returns null only when nothing suitable exists. */
export async function fetchDiseaseInfo(slug: string): Promise<DiseaseInfo | null> {
  try {
    const { data, error } = await supabase
      .from('disease_info')
      .select('*')
      .eq('slug', slug)
      .eq('review_status', 'published')
      .maybeSingle();

    if (!error && data) return { ...data, is_fallback: false };
  } catch {
    // network/SDK failure → fall back below
  }
  const pack = FALLBACK_DISEASE_INFO[slug];
  return pack ? { ...pack, slug, is_fallback: true } : null;
}

/** Fetch published cultivation tips for tomato. Falls back to bundled pack. */
export async function fetchCultivationTips(): Promise<CultivationTip[]> {
  try {
    const { data, error } = await supabase
      .from('cultivation_tips')
      .select('id, title, body, icon_emoji, display_order')
      .eq('crop', 'tomato')
      .eq('review_status', 'published')
      .order('display_order', { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((t) => ({ ...t, is_fallback: false }));
    }
  } catch {
    // fall back below
  }
  return FALLBACK_TIPS;
}

/** True when the raw model class looks healthy. */
export function isHealthyName(raw: string): boolean {
  const clean = raw.toLowerCase();
  return clean.includes('healthy') || clean.includes('normal');
}
