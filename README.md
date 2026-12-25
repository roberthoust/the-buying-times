# Buying Verdict

**Every review, one verdict.** Buying Verdict sums up what expert reviewers and real owners say about a product, shows where they agree and disagree, and links every source. Verdicts are written with AI from the listed sources, checked against them automatically, and approved by an editor before they go live.

**Live site:** https://buyingverdict.com

![Home page](docs/screenshots/home.jpg)

| Verdict page | Comparison article | Best picks | Phone |
| --- | --- | --- | --- |
| ![Verdict page](docs/screenshots/verdict.jpg) | ![Comparison article](docs/screenshots/compare.jpg) | ![Best headphones guide](docs/screenshots/best.jpg) | ![Verdict page on a phone](docs/screenshots/mobile.jpg) |

## What a verdict page shows

1. Headline, product image and a "Check price on Amazon" button, with the affiliate disclosure above it
2. **The Verdict:** a 0 to 10 score, a Buy / Consider / Skip label, a one-line summary, best for / skip if
3. **What experts say**, with each review's score and how it was read
4. **What owners say:** top praise, top complaints, share positive, problems over time
5. **Where they disagree**
6. Specs and alternatives
7. Every source with the date it was checked, plus a link to the method
8. The AI and editor transparency note

## Built from the verdicts

- **Search and product finder**: a search box in the nav finds verdicts, guides, comparisons and problem pages as you type, with an index built from the site's own data (no server, no running cost). `/finder` asks three questions (product type, main use, priority) and shows the 1 to 3 products that fit that use best.
- **Best for a use pages** (`/best/headphones-for-travel`): the AI rates how well each reviewed product fits each use (1 to 5) from the research in its verdict, with reasons and a weak spot that must cite that verdict's sources (checked in code). The editor approves each type's ranking as a whole and can't reorder it. Picks are ranked by fit, then overall score, and a use appears once 3 products fit. Types with few reviewed products show their uses as sections of the Best page instead of separate pages.
- **Common problems pages** (`/problems/<slug>`): `npm run problems` writes what owners and experts report going wrong with one product, from its published verdict only (about $0.10). Owner counts are shown next to the total owner opinions, and code rejects any citation, count or number the verdict doesn't contain. Only products with enough evidence qualify, and an editor approves each one in `/admin`.
- **Comparison articles** (`/compare/<a>-vs-<b>`): `npm run compare` writes an "A vs B" article from two published verdicts in one Claude call (about $0.10). Every reason cites a source from the two verdicts, and code rejects any citation that doesn't exist. An editor approves each one in `/admin`.
- **Best picks** (`/best/<type>`): every product type with two or more verdicts gets a ranked guide, built by code from the verdicts alone, so it updates itself as verdicts are published.

## Honesty rules

- Never claim to have tested or owned a product unless the editor did and the page says so. No fake reviewers.
- Summarize, never copy: at most one short quote per source, with credit.
- Official APIs and allowed sources only; robots.txt and site terms are respected; Amazon is never scraped.
- Nothing publishes automatically: an editor approves every verdict.
- The score is calculated by code from the cited sources (`client/src/lib/score.js`). Until a product has at least 3 expert reviews and 20 owner opinions, it uses the expert average alone and the page says so.

## Documentation

| Page | What it covers |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | How the site, pipeline, drafts repo and Vercel fit together |
| [Frontend](docs/FRONTEND.md) | Routes, pages, components, styling, SEO and prerendering |
| [Verdicts and scoring](docs/VERDICTS-AND-SCORING.md) | The verdict file format, validation and the score formula |
| [Setup](docs/SETUP.md) | Running locally, every environment variable, Vercel settings |
| [AI verdict pipeline](docs/PIPELINE.md) | Each step, the publish gate, cost per verdict, product photos |
| [API reference](docs/API.md) | Every `/api` endpoint, and where data is stored |
| [Editor guide](docs/EDITOR-GUIDE.md) | Reviewing and approving drafts in /admin, the research queue |
| [Operations](docs/OPERATIONS.md) | Deploys, scheduled runs, link checks, unpublishing, troubleshooting |
| [Security](docs/SECURITY.md) | Secrets, admin sign-in, headers, spam protection |
| [Testing](docs/TESTING.md) | The 22 automated tests and what each one proves |

## Tech stack

- **Frontend:** React 19, React Router 7, Vite, CSS Modules, react-helmet-async
- **Backend:** Node.js serverless functions on Vercel (`client/api/`), Nodemailer with Zoho Mail for the contact form
- **AI pipeline:** Claude Haiku 5.5 for reading and Claude Opus 5.5 for writing (Anthropic SDK) with web search and fetch, Gemini for owner-video notes, YouTube Data API v3
- **SEO:** every page prerendered to static HTML, JSON-LD structured data, generated sitemap
- **Data:** one JSON file per verdict in `client/src/data/verdicts/`, validated with Zod before every build

## Project structure

```
client/
├── api/contact.js           # Serverless function: POST /api/contact
├── api/admin/               # Editor sign-in and draft review API (/admin)
├── api/cron/check-links.js  # Weekly check that every source link still works
├── pipeline/                # The AI verdict pipeline (see below)
├── tests/                   # node:test tests with fake Claude, Gemini and HTTP
├── public/                  # Logo, favicons, images, robots.txt, sitemap.xml
├── scripts/                 # Sitemap generator, verdict validator
└── src/
    ├── components/          # Logo, NavBar, ScoreBadge, VerdictCard, Notices, ...
    ├── data/verdicts/       # Published verdicts (one JSON file each)
    ├── data/legacy/         # Older reviews, hidden while they are rebuilt
    ├── lib/score.js         # The documented verdict score formula
    ├── lib/verdicts.js      # Loads verdicts and computes their scores
    └── pages/               # Home, Verdict, VerdictsList, Compare, Best, Guides, HowWeMakeVerdicts, ...
```

## Running locally

Requires Node.js 20.19 or newer.

```bash
cd client
npm install
npm run dev
```

The site runs at http://localhost:5173. To run the contact form's serverless function too, use the Vercel CLI:

```bash
cp .env.example .env   # then fill in the values (see docs/SETUP.md)
npx vercel dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Validate verdicts, build for production and regenerate `sitemap.xml` |
| `npm run lint` | Run ESLint |
| `npm run verdict -- "Product" --asin B0...` | Run the AI pipeline for one product and save a draft for review |
| `npm run queue` | Make drafts for the next products in the /admin "To research" queue |
| `npm run schedule:install` | macOS only: run the queue automatically Mondays and Thursdays at 9:00 (`schedule:remove` to stop) |
| `npm test` | Run the 22 tests for the pipeline, queue, admin and security (no network, no cost; see [docs/TESTING.md](docs/TESTING.md)) |
| `npm run check:verdicts` | Check every verdict: required fields, every claim tied to a listed source, short quotes |

## AI verdict pipeline

`npm run verdict` runs on the editor's computer (a full run takes several minutes) and saves a **draft**. Nothing is published until the editor approves it at `/admin`.

1. **Research** (Claude Haiku 5.5 with web search and fetch): 3 to 6 expert reviews and the official spec page. Amazon and Reddit are blocked, and any page a site's robots.txt disallows is dropped.
2. **Owner data** (official APIs only): long-term owner videos and their comments from the YouTube Data API, Gemini notes on what the owner says in each video, and the Best Buy star rating as context.
3. **Analysis**: classify which comments are real owner opinions, then group praises, complaints, problems over time, and where experts disagree.
4. **Writer**: the verdict page, with every claim tied to source ids.
5. **Checks**: the schema and honesty checks in `src/lib/verdictSchema.js`, a separate fact-check pass, and a score check that re-reads every expert review page for its published score.
6. **Publish gate**: at least 3 expert reviews and 20 owner opinions, no format problems, and every open fact-check error settled in `/admin` (fixed, removed or kept). Approving queues the verdict; everything approved is committed to `main` in one commit (one deploy) daily or from "Put live now" in `/admin`.

Products to research go into a queue in `/admin`; `npm run schedule:install` sets up a macOS launchd job that turns the next 2 into drafts twice a week, with a spending cap per run (`QUEUE_MAX_USD`). Every draft records its token use and cost per step. Drafts live in a private repository (`DRAFTS_REPO`). See `client/.env.example` for the keys.

## Deployment

Deployed on Vercel with `client` as the project's root directory. Set `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_HOST`, and `CONTACT_TO` in the Vercel project's environment variables, plus the pipeline and admin variables listed in `client/.env.example` (`GITHUB_TOKEN`, `DRAFTS_REPO`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `CRON_SECRET`). The AI keys are only needed where `npm run verdict` runs.

## License

All rights reserved. The code is public so it can be read and reviewed, but it may not be copied, reused or hosted without permission. See [LICENSE](LICENSE).
