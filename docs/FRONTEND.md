# Frontend

The website is a React 19 app built with Vite. Every public page is prerendered to static HTML at build time, and React takes over in the browser.

## Routes

All routes are defined in `client/src/App.jsx`.

| Path | Page component | What it shows |
| --- | --- | --- |
| `/` | `Home` | Hero, the 6 latest verdicts, Best picks, "Head to head" (the 4 newest comparison articles, `ComparisonCard`), categories, how a verdict is made |
| `/reviews` | `VerdictsList` | Every published verdict |
| `/reviews/:slug` | `Verdict` | One verdict page (or a placeholder for an older review that is being rebuilt) |
| `/category/:category` and `/category/:category/:subcategory` | `VerdictsList` | Verdicts in a category, e.g. `/category/tech/speakers` |
| `/compare`, `/compare/:a-vs-:b` | `Compare` | `/compare` lists the published comparison articles; `/compare/<a>-vs-<b>` shows one (`ComparisonArticle`): affiliate disclosure, then a "Best pick" box with a price button for the winner (or, when it depends on the buyer, one reason and one button for each product), then the two product cards. The same pair written the other way round redirects to the article, and a pair with no article is a 404. Data: `src/data/comparisons/*.json` |
| `/how-we-make-verdicts` | `HowWeMakeVerdicts` | The method, the score formula, the honesty rules and how the site makes money |
| `/guides` | `Guides` | Lists the "Best X" guides, then the "Best X for a use" pages as compact rows in one panel per product type (`BestUseList`: the top pick, its score, how many are ranked) |
| `/problems/:slug` | `Problems` | "Common problems" article for one product (`ProblemsArticle`): each problem with owner count (out of the verdict's total owner opinions), who it matters to and whether experts saw it, a note that these are owner reports and not failure statistics, then a link to the verdict and its price button. `Article` + `BreadcrumbList` JSON-LD; title from `problemsTitle()` (65 characters max). A product without one redirects to its verdict. Data: `src/data/problems/*.json` |
| `/search?q=` | `Search` | Every published verdict, Best guide, comparison and problems page that matches (`src/lib/search.js`, index built from the bundled data by `src/lib/siteSearch.js`). `noindex`, not in the sitemap. The same `SearchBox` sits in the nav and on `/reviews`: suggestions as you type, Up/Down/Enter/Escape, and it is a plain GET form to `/search`, so pressing Enter before the page's JavaScript has loaded still lands on the results page |
| `/finder` | `Finder` | Product finder: product type (only types with 3+ verdicts) → main use → priority (best overall, owners like it most, fewest reliability problems) → the top 1 to 3 products rated a decent fit or better for that use (best fit first, then the priority), each with its fit and first reason and a price button. Uses come from `src/data/finder.json`; fit ratings from the approved AI ranking in `src/data/useFit/<type>.json` (`src/lib/finder.js`). A type needs 3 verdicts and an approved ranking. No "best value" option, because we show no prices. Every answer is a link (`?type=&use=&priority=`), so a result can be shared and the Back button steps back through the answers. The prerendered page shows step 1; the later steps need JavaScript. Linked from the home page and every `/best` page |
| `/best/:type-for-:use` | `Best` → `BestUse` | "Best X for a use" page, e.g. `/best/headphones-for-travel`: the reviewed products ranked by how well they fit that use (the approved AI ranking in `src/data/useFit/<type>.json`), then overall score. Each pick shows its fit, 1 to 3 cited reasons, its weak spot for the use, its overall score and label, links to the verdict and its problems page, and a price button (placement `best_use`). Products rated 1 or 2 are listed under "Not the best choice". A scope note says how many of the type we've reviewed. A page exists only once 3 products are rated 3 or more, and only for product types with `"usePages": true` in `finder.json` (`src/lib/bestUse.js`); the other types show the same rankings as sections of `/best/<type>`. Listed on `/guides` ("By use"), on the matching `/best/<type>` page ("By use" row) and in the finder results; in the sitemap, IndexNow and search |
| `/best/:subcategory` | `Best` | Every verdict of one product type, ranked by score, with a quick-picks list, best for / skip if, and links to comparisons between them. Built by `src/lib/best.js` for any subcategory with at least 2 verdicts. A type without separate use pages also gets a "Best <type> by use" part (`UseSections`): one panel per use, whose id is the use's slug, with fit, cited reasons and weak spots, then the AI note and the sources |
| `/about`, `/contact`, `/privacy` | `About`, `Contact`, `Privacy` | Static pages. The contact form posts to `/api/contact` |
| `/admin` | `Admin` (lazy-loaded) | The editor page. See [Editor guide](EDITOR-GUIDE.md) and [API reference](API.md) |
| `/products/*` | redirect | Old URLs redirect to `/reviews` (301 in `vercel.json`) |
| anything else | `PageNotFound` | 404 page (`noindex`), sent with status 404 |

`Admin` is loaded with `React.lazy`, so its code is only downloaded by the editor and stays out of the main bundle.

## The verdict page

`src/pages/Verdict.jsx` renders one verdict JSON file. From top to bottom:

1. **Header**: category breadcrumb, headline, evidence line ("Based on 5 expert reviews and 23 owner opinions"), update date, affiliate disclosure, the **Check price on Amazon** button, and the product photo with its credit.
2. **The Verdict**: score badge, Buy / Consider / Skip label, summary, *Best for* and *Skip if*. When the score is preliminary, the page says so and shows how many owner opinions are still needed.
3. **What experts say**: points with source references, plus each review's score and how it was read (published score, or the editor's reading of the review).
4. **What owners say**: summary, praises, complaints and problems over time, with the share of positive opinions once there are at least 20. When the product has a common problems page, a link to it follows.
5. **From our editor** (optional): the editor's own first-hand notes when they own the product, clearly marked as not AI-written.
6. **Where they disagree**.
7. **Sidebar**: specs, alternatives and a second price button. An alternative with a `slug` of a published verdict gets a "Read our verdict" link with that verdict's score; one with an `asin` gets a small "Check price" button (placement `alternative`).
8. **Sources**: every source with outlet, title, date and the date it was checked. Claims link to these as `[1]`, `[2]` (`components/Refs.jsx`).
9. **Footer**: the AI and editor transparency note, and the affiliate disclosure again.

The Verdict box ends with **Ranked by use** (`ProductUseRanks` in `UseLinks.jsx`): links to the "Best X for a use" rankings (pages or sections) that list the product, with its position ("#2 of 5 for travel"). It only shows when a published ranking lists the product as a pick. `/best/<type>` and `/category/<category>/<type>` link to that type's uses (`TypeUseLinks`).

Between the main columns and **Sources** sits **Related reading** (only when there is something to show): the product's common problems page, comparison articles that include the product, the `/best/<type>` guide for its subcategory, and up to 2 other verdicts of the same subcategory, highest score first. It is built in code from published data by `src/lib/related.js` (`components/RelatedReading.jsx`).

If the slug matches an older review from `src/data/legacy/`, the page shows a short "being rebuilt" placeholder (`LegacyReview`, `noindex`) instead of a 404.

## Data loading

`src/lib/verdicts.js` loads every verdict file at build time:

```js
const files = import.meta.glob('../data/verdicts/*.json', { eager: true, import: 'default' });
```

Each verdict gets a `computed` field from `computeVerdict()` (score, label, preliminary flag, counts), and the list is sorted newest first. Pages call `getAllVerdicts()`, `getVerdict(slug)` and `getVerdictsIn(category, subcategory)`. Adding a verdict is just adding a JSON file, with no code changes. Categories and their display names live in `src/lib/site.js`.

## Components

| Component | Purpose |
| --- | --- |
| `NavBar`, `Footer` | Site header and footer (the footer has page links and social profiles) |
| `VerdictCard` | The product card used in grids (image, score, label, summary, evidence counts) |
| `ScoreBadge`, `VerdictLabel` | The `7.5/10` score and the colored Buy / Consider / Skip label |
| `CheckPriceButton` | The Amazon link. Built from the ASIN with the site's Associates tag, or a saved link. Uses `rel="sponsored nofollow noopener"` |
| `Notices` | `AffiliateDisclosure` and `TransparencyNote` (text from `lib/site.js`) |
| `Refs` | Numbered source references that jump to the source list |
| `Seo` | Title, description, canonical URL, Open Graph, Twitter card and JSON-LD for a page |
| `Logo`, `ScrollToTop` | Small helpers |

## Styling

- **CSS Modules**: every component has its own `*.module.css`, so class names never clash.
- **Design tokens** in `src/index.css`: colors (deep navy brand, one blue accent), fonts (Source Serif 4 for headings, Inter for text), radius, shadow, page and reading widths.
- **Color rule**: green, amber and red are only used for Buy, Consider and Skip, so they always mean the same thing.
- **Responsive**: grids and the verdict layout stack into one column on narrow screens (each module sets its own breakpoints, roughly 480 to 900px).

## SEO

- **Prerendering**: `scripts/prerender.js` renders every route in the sitemap through `src/entry-server.jsx` (`renderToString` + `StaticRouter`) and writes `dist/<route>/index.html` with that page's own head tags. Search engines and link previews get the full content without running JavaScript. The build fails if a page renders empty or has `Product`, `Review` or `Rating` structured data.
- **Addresses outside the sitemap** (`src/lib/unlistedPages.js`): Vercel has no catch-all rewrite, so an address without a file is a real 404 (`dist/404.html`). The build also writes the pages that work but shouldn't be indexed (old reviews being rebuilt, categories without a verdict) and small redirect files for reversed comparison pairs and `/problems/<slug>` without an article. `/admin` and `/search` are rewritten to `dist/app.html`, the empty app with `noindex` and no canonical. A new route in `App.jsx` needs a sitemap entry, an unlisted page or a rewrite, or it is a 404 when opened directly.
- **Per-page tags**: `Seo` sets the title, description, canonical URL and social cards through react-helmet-async.
- **Verdict page titles**: `verdictTitle()` in `src/lib/site.js` builds the `<title>` and Open Graph/Twitter title as "<Product> review: 7.5/10, Consider" from the computed score and label, adding the brand if the product name lacks it. It stays within 65 characters: the " | Buying Verdict" suffix is added only if it fits, then the label is dropped, then a trailing "with ..." clause of a long product name. The visible H1 stays "<Product>: the verdict". `comparisonTitle()` ("<A> vs <B>: which should you buy?") and `bestTitle()` ("Best headphones (2026): 6 ranked from expert and owner reviews") are fitted the same way.
- **Meta descriptions**: `metaDescription()` keeps whole sentences up to 155 characters, or cuts between words with an ellipsis if the first sentence is longer (or too short to be useful alone).
- **Structured data (JSON-LD)**:
  - Home: `WebSite` and `Organization` (with social profiles as `sameAs`)
  - Verdict, comparison and problems pages: `Article` about a `Thing` (`articleLd()` in `src/lib/site.js`); verdicts and problems pages also have a `BreadcrumbList`. Never `Product`, `Review` or `Rating`: the score averages other sites' reviews, which Google doesn't allow as a rating of our own.
  - Guides and Best pages: `ItemList`. Contact: `ContactPage`.
- **Sitemap**: `scripts/generate-sitemap.cjs` lists static pages, category pages and every verdict (with `lastmod`).
- **robots.txt**: allows everything except `/admin`. `/admin` and `/api` also send `X-Robots-Tag: noindex`.

## Analytics

Google Analytics 4 loads in `App.jsx` through react-helmet-async. The config lives in `public/analytics.js` instead of an inline script, so the Content Security Policy can block all inline JavaScript.

### Store click tracking

Every outbound store link on the site is a `CheckPriceButton`, and every click on one (including a middle-click to open a new tab) sends one GA4 event through `src/lib/analytics.js`:

| Event | Parameter | Example | Meaning |
|---|---|---|---|
| `affiliate_click` | `product` | `jbl-flip-6` | Verdict slug of the product |
| | `placement` | `header`, `verdict_box`, `after_owners`, `sidebar`, `sticky_bar`, `card`, `comparison`, `best_pick`, `best`, `alternative`, `problems_end`, `finder`, `best_use` | Which button on the page |
| | `page_type` | `verdict`, `verdict_list`, `comparison`, `best_guide`, `best_use`, `problems`, `finder`, `search`, `home`, `other` | Which kind of page, from the URL |

The event is sent with `transport_type: 'beacon'`, so it still arrives after the visitor leaves for Amazon and never delays the link. If analytics isn't loaded (blocked, or during the prerender) the click goes through and nothing is sent. No personal data is in the event. To see `product`, `placement` and `page_type` in GA4 reports, register them once as event-scoped custom dimensions (Admin > Custom definitions).

## Accessibility

- Semantic landmarks (`<main>`, `<article>`, `<aside>`, headed sections with `aria-labelledby`)
- Score badges have text labels ("Score 7.5 out of 10")
- Source references have labels ("Source 3")
- The contact form's honeypot field is hidden from screen readers and keyboard focus
