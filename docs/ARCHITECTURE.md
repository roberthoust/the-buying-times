# Architecture

Buying Verdict has three parts. The **public site** is served by Vercel. The **AI pipeline** runs on the editor's computer. The **editor page** (`/admin`) connects the two.

```
 Editor's Mac                         GitHub                          Vercel
 ─────────────                        ──────                          ──────
 npm run verdict / npm run queue
   │  Claude, Gemini, YouTube APIs
   ▼
 draft JSON + photo ───────────────▶ buying-verdict-drafts (private)
                                          ▲        │
                                          │        ▼
                                     /admin (editor approves) ◀──── buyingverdict.com/admin
                                          │
                                          ▼
                                     the-buying-times (public)
                                     client/src/data/verdicts/*.json ──▶ build + prerender ──▶ buyingverdict.com
```

## Why the pipeline runs locally

A full pipeline run takes several minutes, longer than a Vercel function is allowed to run, so it happens on the editor's Mac. That costs nothing extra. The live site never calls Claude or Gemini and never holds those keys.

## Data flow for one product

1. The editor adds a product (name and Amazon ASIN) to the queue in `/admin`, or runs `npm run verdict` directly.
2. The pipeline researches it and saves a **draft** (`drafts/<id>.json`, plus `drafts/<id>.jpg` for the photo) in the private `buying-verdict-drafts` repo through the GitHub API.
3. The editor opens the draft in `/admin`, settles any open items, edits it if needed, and approves or rejects it.
4. Approving puts the photo and the verdict in the drafts repo's `outbox/` folder. Comparisons, problem pages and later approvals see the approved version right away.
5. **Put live** commits everything waiting in the outbox to `main` of the public repo in one commit: the photo to `client/public/images/reviews/<slug>/cover.jpg` and the verdict to `client/src/data/verdicts/<slug>.json`. It runs from the **Put live now** button in `/admin` and from a daily cron at 13:00 UTC. A day of approvals is one deploy instead of one per file (the free Vercel plan allows 100 deploys a day).
6. The commit triggers a Vercel deploy. The build validates every verdict, prerenders every page to static HTML, and writes `sitemap.xml`.

## The public site

- **React 19 + Vite 7 + React Router 7**, with CSS Modules.
- **Prerendered.** `src/entry-server.jsx` renders each route with `StaticRouter`, and `scripts/prerender.js` writes `dist/<path>/index.html`. Search engines and social previews get full HTML, and React takes over in the browser. Any other address gets `404.html` with status 404; only `/admin` and `/search` open the empty app (`app.html`).
- **SEO.** Each page sets its title, description, canonical link and Open Graph tags with `react-helmet-async`. The home page adds WebSite and Organization JSON-LD, and verdict pages add Article and BreadcrumbList JSON-LD. See [Frontend](FRONTEND.md).
- **Data is plain JSON.** One file per verdict, validated by Zod (`src/lib/verdictSchema.js`) before every build. A bad file fails the build instead of breaking the live site.
- **The score is code, not AI.** `src/lib/score.js` calculates it from the cited sources: 50% expert scores, 30% owner sentiment, 20% reliability. Until a product has 3 expert reviews and 20 owner opinions, only the expert average is used. See [Verdicts and scoring](VERDICTS-AND-SCORING.md).
- **Affiliate links** are built in code from the ASIN and the Associates tag. The disclosure always sits above the first affiliate link.

## Serverless functions (`client/api/`)

| Path | What it does |
| --- | --- |
| `POST /api/contact` | Sends contact form messages through Zoho Mail |
| `/api/admin/session` | Editor sign-in and sign-out (signed cookie) |
| `/api/admin/drafts` | List drafts, show one, serve its photo, and edit, approve or reject it |
| `/api/admin/queue` | Add to, list and remove from the "To research" queue |
| `/api/cron/indexnow` | Daily ping to IndexNow (Bing and others) for verdicts approved in the last two days |
| `/api/cron/check-links` | Weekly check that every source link still works (Vercel cron, Mondays) |

## Key folders

```
client/
├── api/                 serverless functions (above)
├── pipeline/            the AI pipeline, the store, the publish gate, auth, rate limits
│   └── steps/           research, analysis, writer, fact-check (Claude calls)
├── scripts/             verdict and queue runners, schedule installer, sitemap, prerender
├── tests/               node:test tests with fakes (no network)
├── public/              images, icons, robots.txt
└── src/
    ├── components/      shared UI (buttons, cards, notices, score)
    ├── data/verdicts/   published verdicts
    ├── data/legacy/     older reviews, hidden while they are rebuilt
    ├── lib/             score, schema, site settings, verdict loading
    └── pages/           routes, including Admin.jsx
```

## Outside services

| Service | Used for | Where the key lives |
| --- | --- | --- |
| Anthropic (Claude Haiku 5.5 reads, Claude Opus 5.5 writes) | research and comment sorting (Haiku); score check, analysis, writing, fact-check (Opus) | editor's Mac only |
| Google Gemini | notes on long-term owner videos | editor's Mac only |
| YouTube Data API v3 | owner videos and comments | editor's Mac only |
| Best Buy API (optional) | star rating as context | editor's Mac only |
| GitHub API | drafts, publishing | Mac and Vercel |
| Zoho Mail | contact form email | Vercel |
| Google Analytics 4 | traffic (loaded from `public/analytics.js`) | public measurement id |
