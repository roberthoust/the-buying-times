# AI verdict pipeline

The pipeline turns a product name and Amazon ASIN into a **draft** verdict. It never publishes anything. An editor approves every verdict in `/admin`.

```bash
cd client
npm run verdict -- "Product name" --asin B0XXXXXXXX   # one product
npm run queue                                          # next products in the /admin queue
npm run scout -- "Product name" ["Another"]            # check reviews first, about $0.04 each
```

**Check before you queue.** `npm run scout` (`client/pipeline/scout.js`) runs a few web searches limited to the established outlets in `EXPERT_OUTLETS` (`config.js`) and counts their full reviews of that exact model, using the same rules as the full run (no paywalled, summary or deal pages, robots.txt must allow it). Fewer than 3 means the full run would most likely stop. It also counts owner opinions in the comments the full run would use, and says when every review has the same publisher. It also says when a newer model has replaced the product. It reads search results only, so it can miss a review, and it can't see Amazon: still check the Amazon page shows a price. The same check is the "Check reviews" button in /admin; that button needs `ANTHROPIC_API_KEY` set on Vercel too.

Code: `client/pipeline/run.js` (the steps), `client/pipeline/steps/` (Claude calls), `client/pipeline/config.js` (models, prices, limits).

## Steps

| # | Step | What happens | Model |
| --- | --- | --- | --- |
| 1 | Research | Finds 3 to 6 expert reviews, the official spec page and the manufacturer's official photo using web search and fetch. Amazon and Reddit are blocked, and so are review sites whose robots.txt disallows Claude (`NO_AI_OUTLETS` in `pipeline/config.js`: CNET, PCMag, The Verge, Wired, Wirecutter, Serious Eats, Good Housekeeping, ZDNet, Digital Trends, PCWorld, and many kitchen and home sites such as Food & Wine, Epicurious, Allrecipes, The Spruce, Better Homes & Gardens and Delish). The prompt points research at sites that allow it, by product type, and tells it that reviewers often use a shorter model name (for example "Duo60") than the shop title. Any other page a site's robots.txt disallows is still dropped. `npm run check-robots` re-checks the list for free. | Claude Haiku 5.5 |
| 2 | Owner data | Runs at the same time as step 1. Finds up to 8 owner videos (up to 3 places go to long-term reviews, the rest to the videos with the most comments) and up to 1,000 comments from each, newest first, through the YouTube Data API, searching with the words that name the product rather than the full shop title, leaves out videos about another model (see [Owner videos: the right model](#owner-videos-the-right-model)), writes notes on what each owner says, and adds the Best Buy rating as context. | YouTube API, Gemini |
| 3 | Score check | Runs at the same time as step 3's comment sorting. For each expert review, opens that one page and copies the published score exactly as printed ("8.6/10", "4.5 out of 5 stars"), whether the reviewer recommends it, the date and the author. It also takes the pros, cons and test results from the page itself, and these replace the research notes, so the writer and the fact-check work from what the review says. Code then checks them against the page's text: a quote must be there word for word and every number must be printed there, or it is left out (`withPageNotes`). Where the page and the research notes disagree, the page wins and the editor gets a warning. A score that can't be checked becomes a fact-check error, and so does a research score the page text doesn't show. Because star ratings are often images, the check first also reads the page's own rating data (schema.org review data, microdata, or the star image's label, never readers' ratings, fetched only where robots.txt allows); only if that also shows nothing is the research score kept for the editor to check. The printed text must contain the number, or the score isn't trusted. A page that averages or summarizes other people's reviews instead of testing the product (for example a "reviewer verdicts: average of 4 video reviews" box) is removed from the expert reviews; known aggregators are blocked from research in the first place (`AGGREGATOR_SITES` in `pipeline/config.js`). If fewer than 3 experts are left, the run stops. | Claude Opus 5.5 |
| 3 | Classify | Decides which comments are one person's own ownership experience, whether each is positive, negative or mixed, and whether the writer's own unit broke or wore out (150 comments per call, medium effort). See [Which comments count](#which-comments-count). Only the owner opinions come back, which keeps the output short. Opus then reads every reported failure again; it can lower a claim, never add or raise one. | Claude Haiku 5.5, Opus 5.5 |
| 4 | Analysis | Groups praise, complaints, problems over time and where experts disagree. | Claude Opus 5.5 |
| 5 | Writer | Writes the page. Every claim is tied to a source id, with at most one short quote per source. | Claude Opus 5.5 |
| 6 | Checks and photo | Schema and honesty checks, a separate fact-check pass, and the photo download, all at the same time. The fact-check gets the text of every review page code can read (up to 24,000 characters each) and trusts it over the notes; that text is never saved, and a draft note says how many reviews it covered. A US safety recall lookup (`pipeline/recalls.js`, the free CPSC API) adds a recall to the page only when it names this exact model; a near match becomes a draft note to check. `npm run recalls` checks every published verdict. | Claude Opus 5.5 |

The draft is then saved with its **publish gate** result, the fact-check issues, notes, and the token cost of every step.

## The publish gate

A draft can only be approved when all of these are true (`client/pipeline/gate.js`):

- at least **3 expert reviews** with scores
- at least **20 owner opinions**
- no owner video that is on the product's block list
- no format problems in the verdict file
- no fact-check errors, unless the editor confirmed them
- an Amazon ASIN or link, so there is a buy button

### Early stop

If research finds fewer than 3 expert reviews, or classification finds fewer than 20 owner opinions, the run stops **before** the analysis, writing and fact-check steps and prints what it spent. A product that can't pass the gate never pays for those steps.

### Which comments count

- **A fair sample.** Comments are read in a random order that is the same every time, with the videos taking turns (`fairOrder` in `client/pipeline/owners.js`). Reading stops at 200 owners or 2,400 comments.
- **No one counts twice.** One video gives at most 50 owners, each person counts once, and a comment downloaded twice counts once.
- **Only this product.** Each comment is shown to Claude with the title of its video. Under a video about another product or version, or a comparison, a comment counts only if its own words make clear the writer owns this product. "Love mine" under a review of another model doesn't count.

### A second search for reviews

A rebuild of a published page first reads the reviews that page already cites, then searches for others.

Several review sites can belong to one company (`client/src/lib/publishers.js`). When research finds fewer than 4 reviews, or every review has the same publisher, a second, smaller search looks for more on sites not already used. If there is none, the run continues and the draft's notes say so.

### Runs that crash

Each paid step is saved in `client/.cache/runs/` for up to 2 days. Running the same product again picks up after the last finished step. The files are removed once the draft is made, or when a run stops for too few sources. A failed run still reports what it spent, so the queue's spending cap counts it.

## Checking accuracy

`npm run eval:comments -- --model <id> --effort <level>` sorts a fixed sample of owner comments and grades the result against answers checked by hand (`client/tests/eval/comment-labels.json`, ids and labels only; the text is fetched again and kept out of the repository). Run it before changing the comment prompt or model. On December 30, 2026 (276 labeled comments, 54 of them owners), Haiku at medium effort found 53 owners with 1 wrong pick and got 49 of 53 sentiments right; at low effort it made 9 wrong picks. Few of the comments report a failure, so that part of the test is still thin. `npm run rescore` prints what every published verdict would score with the current rules, without changing any.

## Comparison articles

`npm run compare -- <slug-a> <slug-b>` writes an "A vs B" article from two **published** verdicts (`client/pipeline/compare.js`). It is one Claude Opus call with no web searches, because the verdicts already hold the research, so an article costs about $0.10 to $0.20. The first one (AirPods Pro 3 vs Sony WH-1000XM5) cost $0.11.

The writer only sees the two verdicts' own claims, specs and sources. Every reason and round must cite sources as `a:e1` (source e1 of product A) or `b:o2`. Code checks every citation against the two verdicts (`client/src/lib/comparisonSchema.js`), and an article with a citation that doesn't exist can't be published. The draft waits in `/admin` under **Comparisons**. Approving it checks again against the verdicts live at that moment and commits `client/src/data/comparisons/<a>-vs-<b>.json`.

## Common problems pages

`npm run problems -- <verdict-slug>` writes a "<Product> problems: what owners and experts report" article from **one published** verdict (`client/pipeline/problems.js`). Like comparisons, it is one Claude call with no web searches, about $0.10.

- **Gate first.** The verdict must have at least 3 scored expert reviews, at least 20 owner opinions, and at least 3 complaints and problems-over-time entries combined (`problemsGate` in `client/src/lib/problemSchema.js`). Otherwise the script prints why and exits without calling the API.
- **What the writer sees.** Only that verdict's owner complaints, problems over time, *Skip it if* lines, expert points, disagreements and source list, with the verdict's own source ids (`o1`, `e2`).
- **What it writes.** 3 to 7 problems, each with what it is, how many owners mention it (only a count the verdict already states, such as "about 4 owners"), who it matters to, and whether experts saw it too; plus a summary, a bottom line and 1 or 2 short topics for the page title.
- **Checked in code.** Every citation must be a source of the verdict. Every owner count must be a count the verdict's owner text states, and any other number must appear in the verdict's text. First-person or testing claims are refused (quoted reviewer words are allowed). A draft with any of these problems can't be published.

The draft waits in `/admin` under **Problem pages**. Approving checks everything again against the verdict live at that moment and commits `client/src/data/problems/<verdict-slug>.json`. The build check (`npm run check:verdicts`) re-checks that the verdict is live and every citation exists; counts and numbers are checked on approval only, so a later verdict update can't stop the site from building.

## Best-for rankings ("best for a use" pages and the product finder)

`npm run best-uses -- <type>` (or `--all`) rates how well each reviewed product of a type fits each use on that type's fixed list in `client/src/data/finder.json` (`client/pipeline/bestUses.js`). One Claude Opus call per type reads the research in every published verdict of that type (expert points, owner praise, complaints and problems over time, disagreements, specs, "Best for" and "Skip if", with their source ids). There are no web searches.

- **Per product and use**: a fit rating from 1 to 5, 1 to 3 reasons and one weak spot for that use. Each one cites that product's own source ids. The prompt tells it to judge the use, not the overall score, and not to rate above 3 when the evidence about a use is thin.
- **Checked in code** (`rankingProblems` in `client/src/lib/useFitSchema.js`): every product and use is rated, every citation is a source of that product's verdict, no number that isn't in that verdict, no first-person or testing claim.
- **Draft, approved as a whole** in `/admin` under **Best-for pages**. There is no reordering: the order comes from the ratings. Approval checks again against the verdicts live now and goes out with the next put-live as `client/src/data/useFit/<type>.json`.
- **How the site uses it**: products rated 3 or more are a type's picks for a use, ranked by rating, then overall score. A use is shown once it has 3 picks: at `/best/<type>-for-<page>` if the type has `"usePages": true` in `finder.json`, otherwise as a section of `/best/<type>`. Products rated 1 or 2 are listed below as "Not the best choice". The finder shows the best fits first.
- **Budget**: the script estimates each call before making it and stops before passing $1 for the run (`--max-usd` changes it; `--dry-run` only prints the estimates). The first run, on 2026-12-17, cost $0.74: headphones $0.45, air fryers $0.15, speakers $0.14.
- **Run it again after a verdict of that type is published or updated.** A ranking only covers the verdicts it was written from. `npm run check:verdicts` names the rankings that are out of date.

## Cost

Every Claude and Gemini call is logged with its tokens and price (`client/pipeline/cost.js`). The total and per-step costs are saved on the draft and shown in `/admin`.

The first real test run (December 2026, before the cost fixes) cost $4.03, and about $3 of that was the web-search research step. The fixes (medium effort for research, a smaller page-text limit, the early stop and a cheaper Gemini model) haven't been measured on a full run yet, so check the per-step costs on the next draft.

Main cost controls in `config.js`: `maxSearches` (12), `maxFetches` (9), `fetchTokens` (6,000 per page), prompt caching on the research call (its search and fetch rounds re-read everything gathered so far), research at medium effort, and the early stop. A queue run also stops at `QUEUE_MAX_USD`.

## How the Claude calls work (`pipeline/claude.js`)

- **Models**: Claude Haiku 5.5 reads (research and comment sorting) and Claude Opus 5.5 writes (score check, analysis, writer, fact-check). Expert scores set half the verdict, so they are re-checked by Opus on the review page itself rather than taken from Haiku's notes (in the first Haiku run, Haiku missed SoundGuys' printed 8.6/10 and recorded "mixed"). `READ_MODEL` and `WRITE_MODEL` override them; `CLAUDE_MODEL` still overrides the writing model.
- **Server-side fallback**: if Opus declines a request for a policy reason, the API retries it on its default fallback model. Haiku 5.5 has no server-side fallback, so a Haiku decline stops the run with a clear error. The cost log records the model that actually answered, and prices Haiku's long-prompt rate (over 100K tokens per prompt) when it applies.
- **Structured outputs**: steps that need JSON pass a Zod schema, and the answer is parsed and validated.
- Every call is **streamed** and checked for refusals and `max_tokens` truncation. Long web-search turns that pause are resumed up to 4 times.
- **Effort per step**: score check low (one page, four questions), research medium, comment classification medium, analysis, writing and fact-check high.
- **Sources are numbered by code** (`pipeline/sources.js`): `e1…` experts, `s1…` spec pages, `o1…` one per owner YouTube video. Experts without a published score get an editor-scale score from their recommendation (highly recommends 9, recommends 8, with reservations 7, mixed 6, does not recommend 3).

## Product photos

Research suggests the manufacturer's official product image. The pipeline downloads it only from public https sites that allow it in robots.txt. It accepts real JPEG, PNG or WebP files up to 15 MB, judged by the file's own first bytes when a server labels it as a generic download (decoding with Jimp, plus its official WebP plugin, proves the file is an image), rejects images under 800px on the long side, shrinks (never enlarges) them to fit within 1200x1200, puts transparent backgrounds on white (otherwise JPEG turns them black), and re-encodes them as JPEG at quality 88, and saves the photo next to the draft. The editor sees it in `/admin` and chooses whether to use it. Approved photos are credited ("Image: Brand"). Research is told to use only the manufacturer's own pages, never review sites, stores, Amazon or image search, and Amazon can't be fetched at all. A missing photo never stops a draft.

## Content rules the pipeline follows

- Never claims anyone tested or owned a product. First-hand notes come only from the editor and are labeled as theirs.
- Summarizes; never copies review text. At most one short quote per source, with credit.
- Uses official APIs and allowed pages only. Respects robots.txt. Never scrapes Amazon.
- Every page lists its sources and carries the AI and editor transparency note.
- Text from web pages is passed to Claude as data inside tags that it can't close, so a page can't give the model instructions.

## When a run fails

| Message | What it means |
| --- | --- |
| `Only N expert reviews found` / `Only N owner opinions found` | Not enough sources for the gate. Try a more popular product or a later date. |
| `Product photo: ...` note on the draft | No usable official photo. Approve without one only if the product already has an image. |
| `Gemini summarized none of N videos` note on the draft | Usually a setup problem. Check `GEMINI_API_KEY`, and set `GEMINI_MODEL` in `client/.env` to a model your key can use (new keys can't use some older models). |
| `--asin must be the 10-character code from the Amazon product page` | The ASIN must be 10 capital letters or numbers, from the Amazon link after `/dp/`. |
| `ANTHROPIC_API_KEY is not set` | Add it to `client/.env`. |
| `Claude declined this request` / `cut off at max_tokens` | Claude refused (even after the server-side fallback) or ran out of room. The run stops instead of saving a broken draft. |

## Owner videos: the right model

A title that names the product isn't enough: "JBL Charge 6 review" once counted toward the Charge 5. A video is only used if it passes these checks:

1. **Block list** (`client/pipeline/ownerVideoRules.js`, by ASIN). Blocked videos are never read, counted or cited. A draft that already cites one can't be approved, and a re-check stops without spending anything, because the owner count needs new research.
2. **Model check** (`client/pipeline/videoModel.js`), on the title and description. A video is left out if it names another number ("Charge 6"), another generation ("Gen 2", when the product name doesn't say so) or never mentions a word of the model's name ("Stratos").
3. **Release date.** If research finds when this exact model came out, videos made more than 45 days earlier are left out.

Every video left out is listed with the reason in the draft's notes in /admin, and in the error when too few owner opinions remain. If a video was left out by mistake, add it to the product's `allow` list: it is then always read and skips checks 2 and 3. The checks read text only, so a wrong model that the video never names still has to be blocked by hand. Put the generation in the product name (for example "Kindle Paperwhite 12th Gen") when there is more than one.

## YouTube quota

YouTube's free Data API quota is 10,000 units a day, reset at midnight Pacific. A search costs 100 units and everything else 1, so searches are what limit a day's runs. To stretch it:
- The owner-video search runs first, on its own, before research. If the quota is used up, the run stops there with "YouTube's daily limit is used up" and nothing is spent; a queued product goes back to waiting, and the rest of that run waits too.
- Searches stop once the videos that match the product hold enough comments to read (2,400, counting at most 1,000 per video), often after 1 or 2 of the 4 searches.
- Searches are cached on disk for two weeks (`client/.cache/youtube/`, set by `scripts/runQueue.js` and `scripts/verdict.js`; `YOUTUBE_CACHE_DIR` changes the folder), so retrying a product costs no search quota. The cache holds search results only, never the API key.

