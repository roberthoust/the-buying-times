# Setup

## Requirements

- Node.js 20.19 or newer
- A GitHub account with access to the site repo and the private drafts repo
- For the pipeline: API keys for Anthropic, Gemini and YouTube

## Run the site

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173. To run the serverless functions (contact form, `/admin`) as well, use `npx vercel dev`.

## Environment variables

Copy `client/.env.example` to `client/.env` and fill it in. `client/.env` is in `.gitignore`. Never commit it, and keep it private (`chmod 600 client/.env`).

| Variable | Needed on | What it is |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Mac | Claude key, from platform.claude.com > Settings > API keys |
| `GEMINI_API_KEY` | Mac | Gemini key, from Google AI Studio |
| `READ_MODEL` | Mac (optional) | Model for research and comment sorting (default `claude-haiku-5-5`) |
| `WRITE_MODEL` | Mac (optional) | Model for the score check, analysis, writing and fact-check (default `claude-opus-5-5`; `CLAUDE_MODEL` also works) |
| `GEMINI_MODEL` | Mac (optional) | Override the Gemini model (default `gemini-3.1-flash-lite`) |
| `YOUTUBE_API_KEY` | Mac | Google Cloud API key limited to YouTube Data API v3 |
| `BESTBUY_API_KEY` | Mac (optional) | Best Buy star rating, shown as context only |
| `QUEUE_BATCH` | Mac | Products per queue run (default 2) |
| `QUEUE_MAX_USD` | Mac | The most one queue run may spend (default $5) |
| `GITHUB_TOKEN` | Mac and Vercel | Fine-grained token with Contents read/write on the two repos below |
| `DRAFTS_REPO` | Mac and Vercel | `roberthoust/buying-verdict-drafts` (private) |
| `SITE_REPO` | Mac and Vercel | `roberthoust/the-buying-times` |
| `SITE_BRANCH` | Mac and Vercel | `main` |
| `ADMIN_PASSWORD` | Vercel (and Mac for `vercel dev`) | 16+ characters; shorter passwords are refused |
| `ADMIN_SESSION_SECRET` | Vercel | 32+ random characters: `openssl rand -base64 48` |
| `CRON_SECRET` | Vercel | Random string that Vercel sends to the cron jobs (weekly link check, daily IndexNow ping) |
| `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_HOST`, `EMAIL_PORT`, `CONTACT_TO` | Vercel | Zoho Mail SMTP for the contact form (`smtp.zoho.com`, port 465). Leave `EMAIL_HOST` empty to use Gmail. `CONTACT_TO` defaults to `EMAIL_USER` |

The AI keys never go to Vercel. The live site doesn't call Claude, Gemini or YouTube.

Without `GITHUB_TOKEN`, the pipeline and `/admin` (under `vercel dev`) use local files in `client/.drafts/`, and approving writes the verdict straight into `client/src/data/verdicts/`. That's useful for trying the whole flow without GitHub. On Vercel, a missing token is an error instead.

## Vercel project

- Root directory: `client`
- Framework: Vite (the build command and output come from `package.json`)
- Add the Vercel variables above in Project > Settings > Environment Variables, then redeploy.
- Domain: `buyingverdict.com` is Production. `www` and `thebuyingtimes.vercel.app` redirect to it with a 308.

## First pipeline run

```bash
cd client
npm run verdict -- "Product name" --asin B0XXXXXXXX   # optional: --slug my-slug
```

The ASIN is the 10-character Amazon product id, found in the product link after `/dp/`. When the run finishes, the draft shows up in `/admin`. See [PIPELINE.md](PIPELINE.md) for what happens during the run.
