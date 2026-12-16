# Security

The repository is public, so it holds no secrets. This page describes how the site protects keys, the editor page and its visitors.

## Secrets

- Keys live only in `client/.env` on the editor's Mac (git-ignored, `chmod 600`) and in Vercel's environment variables.
- The AI keys (Anthropic, Gemini, YouTube) never go to Vercel. The live site can't spend money on AI.
- The GitHub token is fine-grained: it only has Contents read/write on the site repo and the private drafts repo.
- Drafts sit in a private repository, so unapproved content is never public.
- GitHub 2FA and Vercel 2FA are on, and Dependabot security updates are enabled.

## Editor page (`/admin`)

- One password (`ADMIN_PASSWORD`, at least 16 characters). Both values are hashed with SHA-256 and compared with `timingSafeEqual`, so timing doesn't leak the password, and a wrong password waits one second before answering.
- The session is an `HttpOnly`, `Secure`, `SameSite=Strict` cookie (scoped to `/api/admin`), signed with HMAC-SHA256 using `ADMIN_SESSION_SECRET`. It expires after 8 hours and can't be forged without the secret.
- 5 sign-in attempts per 15 minutes per IP address.
- Every admin API call checks the session first.
- Drafts are re-checked against the schema on every edit and must pass before they can be published. Draft ids and slugs must match `^[a-z0-9-]+$` before they're used in a file or GitHub path, so a crafted id can't reach other folders.
- The page is served with `X-Robots-Tag: noindex`.

## Public site

- Strict security headers on every page (`client/vercel.json`): Content-Security-Policy, HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy and Permissions-Policy.
- Contact form: hidden honeypot field, a minimum time to fill in (3 seconds), 3 messages per 10 minutes per IP, and length limits. Bots get a normal-looking success, so they don't adapt. Nodemailer 10.
- The rate limits are kept in memory per function instance, so they slow bots down rather than being a hard guarantee. Vercel's firewall can add a hard limit on top.
- The Content-Security-Policy allows no inline scripts. That's why the Google Analytics setup lives in `public/analytics.js`.
- React escapes everything it renders, and the site doesn't use `dangerouslySetInnerHTML`.
- Affiliate links use `rel="sponsored nofollow noopener"`.
- Verdict links must be https (or `#section` links on the same page). The schema rejects anything else.

## Pipeline

- Web page text, comments and video notes are passed to Claude inside `<source>` / `<comment>` tags with `<` escaped, so they can't close the tag, and every step is told that text inside is data, not instructions.
- Nothing the AI writes goes live without the editor's approval, and a separate fact-check pass reviews every claim first.
- Queue runs stop at `QUEUE_MAX_USD`, and a product with too few sources stops before the expensive steps.
- Photos are only downloaded from public https hosts: no IP addresses, localhost, passwords in the link, or custom ports. Size and format are checked, and robots.txt is respected.
- Amazon and Reddit can't be searched or fetched (blocked in the tool settings), and robots.txt is respected for research pages and the weekly link check.
- Photo downloads happen on the editor's Mac, never on Vercel. The size limit is 15 MB with a 20-second timeout, and the file must decode as a real JPEG or PNG.

## Reporting a problem

Email hello@buyingverdict.com.
