# Verdicts and scoring

## One file per verdict

Every published product is a JSON file in `client/src/data/verdicts/<slug>.json`. The file name must match the `slug`. The website, the build check, the pipeline and the admin API all use the same Zod schema, `client/src/lib/verdictSchema.js`.

### Fields

| Field | Type | Notes |
| --- | --- | --- |
| `slug` | string | Lowercase letters, numbers and dashes. Used in the URL `/reviews/<slug>` |
| `productName`, `title`, `headline` | string | `headline` is optional |
| `brand`, `category`, `subcategory` | string | Categories are listed in `src/lib/site.js` (`tech`, `home`, `kitchen`) |
| `image`, `imageAlt`, `imageCredit` | string | Usually `/images/reviews/<slug>/cover.jpg`. The credit is at most 80 characters, e.g. "Image: JBL" |
| `amazon` | `{ asin?, url? }` | The ASIN is 10 capital letters or digits. Any URL must be `https://` |
| `published`, `updated` | string | Dates (`YYYY-MM-DD`) |
| `verdict` | `{ summary, bestFor[], skipIf[] }` | `bestFor` and `skipIf` are **claims** |
| `experts` | `{ summary, points[] }` | Each point has `heading`, `text` and `sources` |
| `versionNote` | object, optional | `text` and `sources[]`. For a page whose evidence covers more than one version of the product. Shown near the top of the verdict |
| `owners` | object | `opinionsCount`, `positiveShare` (0 to 100, or `null`), `mixedShare` and `failures` (`{ broke, wore }`; missing on verdicts made before December 30, 2026), `reliabilityDeductions` (0 to 10), `summary`, `praises[]`, `complaints[]`, `problemsOverTime[]` |
| `disagreements` | array | `{ topic, text, sources }` |
| `specs` | array | `{ label, value, source }` |
| `alternatives` | array | `{ name, text, sources, slug?, asin? }`. `slug` is the alternative's own verdict on this site: when that verdict is published the page links its name and shows "Read our verdict" with its score. `asin` (10 characters, from Amazon) adds a small "Check price" button with the affiliate tag. Both are optional and filled in by hand; the pipeline doesn't write them, so a rebuilt verdict needs them added again |
| `sources` | array (at least 1) | See below |
| `editorNotes` | optional | The editor's first-hand notes. Allowed through by `.passthrough()` |

A **claim** is `{ "text": "...", "sources": ["e1", "o2"] }`, and every claim needs at least one source id.

### Sources

```json
{
  "id": "e1",
  "type": "expert",
  "outlet": "Tom's Guide",
  "title": "JBL Charge 5 review",
  "url": "https://www.tomsguide.com/reviews/jbl-charge-5",
  "author": "Michael Gowan",
  "published": "2021-04-23",
  "checked": "2026-12-15",
  "quote": "optional, 15 words or fewer",
  "score": { "value": 7, "scale": 10, "basis": "editor", "label": "Recommends with reservations" }
}
```

- `type` is `expert`, `owner` or `spec`. The pipeline numbers them `e1, e2...`, `o1...` and `s1...`.
- `checked` is the date the link was last confirmed to work.
- `score.basis` is `published` when the outlet gave a score (e.g. 4/5), or `editor` when it didn't and the review's recommendation was mapped to a number:

| Review says (read by the AI) | Score used |
| --- | --- |
| Highly recommends | 9 / 10 |
| Recommends | 8 / 10 |
| Recommends with reservations | 7 / 10 |
| Mixed | 6 / 10 |
| Does not recommend | 3 / 10 |

## Validation

`verdictProblems(data, fileName)` returns a list of readable problems. An empty list means the file is valid. Besides the schema itself, it checks:

1. **Every source id exists.** Any id used in a `source`/`sources` field must be in the `sources` list.
2. **Quotes stay short.** A quote over 15 words is a problem, since the site summarizes and never copies.
3. **No first-person claims** in AI-written text (verdict summary, expert summary, owner summary, expert points): no "I", "my", "we tested", "hands-on" and so on. The editor's own notes are kept separately in `editorNotes`.
4. **Links are safe.** Source URLs must be `https://` or a `#section` on the same page, and the Amazon URL must be `https://`. That blocks `javascript:`, `data:` and plain `http:` links.
5. **The slug matches the file name.**

It runs:
- before every build (`npm run build` runs `prebuild`), or on its own with `npm run check:verdicts`
- on every pipeline draft
- every time the editor saves or approves a draft in `/admin`

## The score

The formula lives in `client/src/lib/score.js` and is explained to readers on `/how-we-make-verdicts`. The AI never chooses the score: code calculates it from the cited sources.

```
score = 0.5 × E + 0.3 × O + 0.2 × R          (all on a 0–10 scale)

E = average expert score, each scaled to 0–10   (e.g. 4/5 → 8.0)
O = (positive share + half the mixed share) ÷ 10   (e.g. 70% positive, 20% mixed → 8.0)
R = 10 − reliability deductions
```

**Reliability deductions** are calculated by code (`reliabilityDeduction` in `score.js`) from owners who say their own unit broke or wore out: 1 point for every 2.5% of owners whose unit broke, stopped working or needed repair, up to 10. Wear (peeling pads, a weaker battery) counts half. It is a share, so a product isn't marked down for having more owners. For example, 3 failures among 120 owners is 1 point; 12 among 100 is 4.8.

**Labels**: 8.0 and up is **Buy**, 6.0 to 7.9 is **Consider**, below 6.0 is **Skip**.

The label follows the score. The one exception is a product with a `recall`, which is never a Buy: it stops at Consider.

**Confidence** is shown under the verdict and never changes the label. It depends on how much evidence there is (`SOLID_EVIDENCE` in `score.js`):

- *Medium*: at least 4 expert reviews, from at least 2 publishers (`src/lib/publishers.js` lists sites with the same owner), and at least 30 owner opinions.
- *High*: the same, with 100 or more owner opinions.
- *Low*: less than that. The page adds a "the evidence is thin" note that says what is short.

### Preliminary scores

A full score needs at least **3 scored expert reviews** and **20 owner opinions** (`MIN_EXPERTS`, `MIN_OWNER_OPINIONS`):

| Evidence | Score shown |
| --- | --- |
| 3+ experts and 20+ owner opinions | Full formula, labeled normally |
| 3+ experts, fewer than 20 owner opinions | Expert average only, marked *preliminary* ("Expert score") |
| Fewer than 3 experts | No score ("–") |

No score is sent to search engines as a rating: it averages other sites' reviews, which Google doesn't allow as our own `Review` markup. Verdict pages are marked up as an `Article` instead.

### What counts as an owner opinion

- A YouTube comment where the writer describes their own experience owning this exact product (Claude classifies each comment). Under a video about another product or version, it counts only if the writer's own words make clear they own this one. Each person counts once, and one video gives at most 50 owners
- A YouTube video where the presenter says they own and have used the product (Gemini reads the video)

Store star ratings (Best Buy) are shown as context only and are **not** counted. The "% positive" figure is hidden until there are 20 owner opinions, so a handful of comments is never shown as a percentage.

## Adding or editing a verdict by hand

1. Create or edit `client/src/data/verdicts/<slug>.json` (copy `jbl-charge-5.json` as a template).
2. Put the photo at `client/public/images/reviews/<slug>/cover.jpg`.
3. Run `npm run check:verdicts` and fix anything it reports.
4. Commit. The sitemap, the category pages and the prerendered page update on the next build.

Normally verdicts come from the [AI pipeline](PIPELINE.md) and are approved in [/admin](EDITOR-GUIDE.md) instead.
