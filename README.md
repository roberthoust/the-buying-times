# The Buying Times

A product review and affiliate marketing website. Reviews, buying guides, and blog posts for tech, home, and kitchen gear, with pages built from structured JSON data and set up for search engines.

**Live site:** https://thebuyingtimes.vercel.app

![Home page](docs/screenshots/home.jpg)

| Reviews with category filters | Review page |
| --- | --- |
| ![Reviews list](docs/screenshots/reviews.jpg) | ![Review page](docs/screenshots/review-detail.jpg) |

| Buying guide |
| --- |
| ![Buying guide](docs/screenshots/guide.jpg) |

## Features

- **19 product reviews** loaded from JSON files, each with a rating, pros and cons, and affiliate links
- **Category and subcategory filtering** (Tech, Home, Kitchen, Entertainment)
- **Buying guides and blog posts**
- **SEO:** per-page titles and meta tags, Open Graph and Twitter cards, JSON-LD structured data (Product, Review, ItemList), and a sitemap generated at build time
- **Contact form** handled by a Node.js serverless function that emails messages with Nodemailer
- **Content validation script** that checks every review's JSON against a schema

## Tech stack

- **Frontend:** React 19, React Router 7, Vite, CSS Modules, react-helmet-async
- **Backend:** Node.js serverless function on Vercel (`client/api/contact.js`), Nodemailer
- **Tooling:** ESLint, Zod (review validation), Node scripts for sitemap and content

## Project structure

```
client/
├── api/contact.js          # Serverless function: POST /api/contact
├── public/                 # Images, favicons, robots.txt, sitemap.xml
├── scripts/                # Sitemap generator, review scaffolding and validation
└── src/
    ├── components/         # NavBar, Footer, ReviewCard, Hero, ...
    ├── data/reviews/       # One JSON file per review
    ├── data/guides/        # Buying guide data
    ├── lib/reviews.ts      # Loads and looks up review data
    └── pages/              # Home, Reviews, ReviewDetail, Guides, Blog, Contact, ...
```

## Running locally

Requires Node.js 20.19 or newer.

```bash
cd client
npm install
npm run dev
```

The site runs at http://localhost:5173. The contact form needs the serverless function, which `npm run dev` does not serve. To run the whole thing, including `/api/contact`, use the Vercel CLI:

```bash
cp .env.example .env   # then fill in your Gmail address and app password
npx vercel dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Build for production and regenerate `sitemap.xml` |
| `npm run lint` | Run ESLint |
| `npm run new:review <slug>` | Create a new review JSON file and image folder |
| `npm run check:reviews` | Validate all review data |

## Deployment

Deployed on Vercel with `client` as the project's root directory. Set `EMAIL_USER`, `EMAIL_PASS`, and `CONTACT_TO` in the Vercel project's environment variables.
