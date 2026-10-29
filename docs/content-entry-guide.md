# Content Entry Guide (Supabase Dashboard)

FarmEasy fetches published rows by **stable kebab-case slug** at runtime. Follow
this guide to add or update content without touching code.

## Valid disease slugs (kebab-case, fixed vocabulary)

```
early-blight            late-blight            bacterial-spot
leaf-mold               septoria-leaf-spot     spider-mites
target-spot             yellow-leaf-curl-virus
mosaic-virus            healthy
```

Slugs are lowercase with hyphens (e.g. `early-blight`, **not** `Early_Blight`).
A wrong slug simply means the app can't match the row.

---

## Adding / updating a disease → table `disease_info`

| Column | Rules |
|---|---|
| `slug` | one of the valid slugs above · unique |
| `display_name` | human-readable, e.g. `Early Blight` |
| `description` | 1–2 sentences: what it is |
| `symptoms` | leaf symptoms a farmer can SEE |
| `causes` | pathogen + favourable conditions |
| `prevention` | actionable, climate-aware (Karnataka) steps |
| `management` | treatments, organic first, then chemical (label rates) |
| `expert_consultation` | optional: when to visit KVK/extension |
| `source_urls` | array of university/extension links |
| `review_status` (added by 007) | `published` or `draft` — **draft rows are invisible to the app** |

## Adding symptom checks → tables `symptom_questions` + `symptom_rules`

**Rules of the game:** per disease, add **3–4 questions** (max 3 are ever shown to
the farmer, one at a time). Ask only what a farmer can observe:

- `question_text` — short question about one visible signal
- `observable_symptom` — the concrete thing to look for (shown as a hint chip)
- `display_order` — best diagnostic first (1, 2, 3)
- `is_active` (007) — set `false` to retire a question → hidden from selection
- `unique_key` (007) — auto-backfilled as `slug-q<display_order>`; set it yourself for imported rows

Then create **3 rules per question** (`symptom_rules.question_id = question.id`):

| answer | evidence_type | typical weight |
|---|---|---|
| `yes` | `supporting` | 1.0 |
| `no` | `conflicting` | 0.8 |
| `not_sure` | `insufficient` | 0.3 |

`explanation` (007) is shown to the farmer in the results evidence list, e.g.
*"The absence of this symptom argues against this disease."*

**Verdicts the engine reports:** `CONFIRMED` (≥70 % support), `SUPPORTED` (40–69 %),
`INCONCLUSIVE`, `CONFLICTING` (≥50 % against). Keep thresholds in mind when wording
questions — avoid questions that are trivially true for many diseases.

**Multi-candidate note:** the service automatically asks 2 questions from the top
candidate and 1 from the runner-up candidate (top-3 model scores, deterministic,
no AI). You do not need to mark any row as a "runner-up question".

## Adding cultivation tips → table `cultivation_tips`

| Column | Notes |
|---|---|
| `crop` | `tomato` |
| `title` | short action phrase, e.g. `Water at the Base` |
| `body` | one or two sentences |
| `icon_emoji` | one emoji shown in a tinted square |
| `display_order` | 1–4 (first four are shown on Home) |
| `review_status` / `source_url` (007) | as above |

The app shows bundled fallback tips whenever the table is empty or unreachable.

---

## Publishing workflow

1. Enter/edit rows with `review_status = 'draft'` → verify on device (drafts are hidden,
   so preview via yourself temporarily setting `published` is fine on staging projects).
2. Have a second person cross-check the science + farmer wording.
3. Flip `review_status = 'published'`.
4. Content is picked up by the app within one request; the ML service caches symptom
   content for up to 5 minutes.
