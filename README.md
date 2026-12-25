# Buying Verdict

**Every review, one verdict.** Buying Verdict sums up what expert reviewers and real owners say about a product, shows where they agree and disagree, and links every source. An AI pipeline researches and writes each page, code checks it against its sources, and nothing goes live without manual approval.

**Live site:** https://buyingverdict.com

React 19 · Node.js serverless functions on Vercel · Claude and Gemini APIs · YouTube Data API · Zod · 130+ automated tests

![Home page](docs/screenshots/home.jpg)

| Verdict | Comparison | Best for a use | Common problems | Phone |
| --- | --- | --- | --- | --- |
| ![Verdict page](docs/screenshots/verdict.jpg) | ![Comparison article](docs/screenshots/compare.jpg) | ![Best headphones for travel](docs/screenshots/best.jpg) | ![Common problems page](docs/screenshots/problems.jpg) | ![Verdict page on a phone](docs/screenshots/mobile.jpg) |

## Engineering highlights

- **AI output is checked, not trusted.** Every point must cite a listed source, and code rejects citations that don't exist. A separate fact-check pass compares the draft with the research, and expert scores are re-read from the review pages. Wrong claims are corrected, and claims that can't be confirmed are removed.
- **Publishing can't break the site.** Comparisons, rankings and problems pages cite a verdict's sources by id. Before an update goes live, code works out which live pages a rebuilt verdict would break and holds it back, along with anything that depends on it.
- **One commit per update.** Approved pages wait in an outbox and go live together, so a batch of approvals is a single commit and a single deploy.
- **Wrong-model filtering.** Owner videos are checked for model numbers, generations and release dates, so opinions about a Charge 6 don't count toward a Charge 5. A block list covers what text can't reveal.
- **Cost control.** A cheaper model reads and a stronger one writes. Runs stop early when a product lacks evidence, and every draft records its cost per step.
- **Static and fast to crawl.** Every public content page is prerendered to HTML with structured data, and unknown addresses return a real 404.

## How it works

```mermaid
flowchart TD
  Q[Research queue] --> R[Research: expert reviews and specs]
  Q --> O[Owner data: YouTube comments and videos]
  R --> W[Analyze and write]
  O --> W
  W --> C[Schema, fact and score checks]
  C --> A{Approval in /admin}
  A -->|on hold| H[Waits with a reason]
  A -->|approved| P[Cross-reference check]
  P -->|safe| L[One commit, one deploy]
  P -->|would break a live page| B[Held back]
```

1. **Research:** Claude Haiku 5.5 with web search and fetch finds expert reviews and the official spec page. Amazon and Reddit are never read, and pages a site's robots.txt disallows are dropped.
2. **Owner data:** official APIs only. Comments and long-term owner videos come from the YouTube Data API, with Gemini notes on what each owner says.
3. **Analysis and writing:** Claude Opus 5.5 groups praise, complaints, problems over time and disagreements, then writes the page with every point tied to source ids.
4. **Checks:** a Zod schema and honesty rules, the fact-check, and the score check.
5. **Publish gate:** at least 3 scored expert reviews and 20 owner opinions, a valid file and no open fact-check errors.
6. **Approval:** drafts wait at `/admin` to be approved, edited, rejected or put on hold with a reason. Approved pages go live from **Put live now** or a daily cron job.

The score is calculated by code, not by the AI: 50% expert scores, 30% share of positive owner opinions, 20% reliability ([`score.js`](client/src/lib/score.js)). More detail is in the [pipeline docs](docs/PIPELINE.md).

## What's on the site

| Page | What it does |
| --- | --- |
| **Verdicts** (`/reviews/<slug>`) | A 0 to 10 score, Buy / Consider / Skip, what experts and owners say, where they disagree, specs, alternatives and every source |
| **Comparisons** (`/compare/<a>-vs-<b>`) | "A vs B" articles written from two published verdicts, citing the sources of both |
| **Common problems** (`/problems/<slug>`) | What goes wrong with one product. Code rejects any citation, owner count or number its verdict doesn't contain |
| **Best picks** (`/best/<type>`) | Ranked guides built by code for every product type with two or more verdicts |
| **Best for a use** (`/best/headphones-for-travel`) | Products rated 1 to 5 for each use, with cited reasons and a weak spot. A use needs at least 3 good fits to appear |
| **Search and finder** (`/search`, `/finder`) | Instant search and a three-question product finder, both running in the browser on the site's own data |

## SEO

- Prerendered HTML for every page in the sitemap, with its own title, description and Open Graph tags
- JSON-LD structured data (Article, ItemList, BreadcrumbList, Organization, WebSite)
- Real 404 responses, and permanent redirects for retired pages
- A sitemap generated on every build, and a daily IndexNow job that tells Bing and other engines about new and updated verdicts, problems pages and rankings

## Honesty rules

- No claims of testing or owning a product in AI-written text, and no fake reviewers.
- Summarize, never copy: at most one short quote per source, with credit.
- Official APIs and allowed sources only. Amazon is never scraped.
- Pages say that they were written with AI, and affiliate links are disclosed.

## Tech stack

- **Frontend:** React 19, React Router 7, Vite, CSS Modules, react-helmet-async
- **Backend:** Node.js serverless functions and cron jobs on Vercel (`client/api/`), Nodemailer for the contact form
- **AI pipeline:** Anthropic SDK (Claude Haiku 5.5 reads, Claude Opus 5.5 writes), Google Gen AI SDK (Gemini), YouTube Data API v3
- **Data:** one JSON file per page in `client/src/data/`, validated with Zod before every build. Drafts live in a private GitHub repository
- **Security:** signed admin sessions, sign-in and contact form rate limits, a content security policy and other security headers
- **Testing:** Node's built-in test runner with fake Claude, Gemini, YouTube and GitHub responses, so tests need no keys and cost nothing

## Running locally

Requires Node.js 20.19 or newer.

```bash
cd client
npm install
npm run dev
```

The site runs at http://localhost:5173 and needs no keys. To run the pipeline or the serverless functions, copy `.env.example` to `.env` and follow the [setup guide](docs/SETUP.md).

| Command | What it does |
| --- | --- |
| `npm test` | Run the automated tests |
| `npm run lint` | Run ESLint |
| `npm run build` | Validate the data, build, generate the sitemap and prerender every page |
| `npm run scout -- "Product"` | Check whether a product has enough expert reviews before researching it |
| `npm run verdict -- "Product" --asin B0...` | Research one product and save a draft |
| `npm run queue` | Make drafts for the next products in the research queue |
| `npm run compare -- <slug-a> <slug-b>` | Write a comparison from two published verdicts |
| `npm run problems -- <slug>` | Write a common problems page from a published verdict |
| `npm run best-uses -- --all` | Rate how well products fit each use |

## Project structure

```
client/
├── api/          # Serverless functions: admin, contact form, cron jobs
├── pipeline/     # AI pipeline, checks, publish gate and draft storage
├── scripts/      # Command-line tools, sitemap and prerendering
├── src/
│   ├── components/, pages/   # The React site, including /admin
│   ├── data/                 # Published verdicts, comparisons, problems pages and rankings
│   └── lib/                  # Scoring, schemas, search and ranking logic
└── tests/        # Automated tests
docs/             # Detailed documentation
```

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
| [Testing](docs/TESTING.md) | How the tests work and what they cover |

## License

All rights reserved. The code is public so it can be read and reviewed, but it may not be copied, reused or hosted without permission. See [LICENSE](LICENSE).
