# Operations

## Deploying

Every push to `main` deploys to Production on Vercel. The free (Hobby) plan allows 100 deploys a day, so:

- **Approvals are batched.** Publishing in `/admin` marks a file approved. Everything approved goes to `main` in one commit (one deploy) from the **Put live now** button at the top of `/admin`, or from the daily cron at 13:00 UTC (`/api/cron/put-live`).
- **A rebuilt verdict waits for the pages that cite it.** Comparisons, problems pages and best-for rankings cite a verdict's sources by id, and a rebuilt verdict numbers its sources again. If going live would leave a live page citing a missing or different source, that verdict (and its photo) stays in the outbox and everything else goes live. See "Replacing a verdict" below.
- **Items on hold are skipped.** The hold is `hold: { reason, at }` on the draft in the drafts repo (`client/pipeline/hold.js`), set and released in `/admin`.
- **Pull requests get no preview deploy.** `vercel.json` (`git.deploymentEnabled`) deploys `main` only. To check a pull request on your phone, push its branch under a name that starts with `preview-`, which does deploy: `git push origin <branch>:preview-<branch>`. Vercel shows the preview link on that branch's commit on GitHub. Delete the branch afterwards: `git push origin --delete preview-<branch>`.
- **Commits that only change tests or `.md` files skip the build** (`ignoreCommand` in `vercel.json`). Vercel still counts a skipped build as a deploy, so this saves build time, not quota.

The build fails, and the live site stays as it was, if:

- a verdict file is invalid (`npm run check:verdicts` runs first)
- a page fails to prerender

Before merging, run in `client/`: `npx eslint .`, `npm test`, `npm run build`.

## Scheduled drafts (macOS)

```bash
cd client
npm run schedule:install   # Mondays and Thursdays at 9:00
npm run schedule:remove    # stop
```

This uses launchd, which is built into macOS. If the Mac is asleep at 9:00, the run starts when it wakes. Each run processes `QUEUE_BATCH` products (default 2) and stops at `QUEUE_MAX_USD` (default $5).

- Log: `~/Library/Logs/buying-verdict-queue.log`
- Keep the project outside Desktop, Documents and iCloud (for example `~/Code`), or macOS may block the background job.
- Items stuck as "running" for over 3 hours (for example after a crash) go back into the queue.

## Weekly link check

Vercel runs `/api/cron/put-live` every day at 13:00 UTC (Vercel may start it up to 59 minutes late). It commits everything approved in `/admin` since the last update to `main` in one commit, if anything is waiting.

Vercel runs `/api/cron/indexnow` every day at 15:00 UTC. It tells IndexNow (Bing and the engines that share its pings) about verdicts approved or updated in the last two days, so they are crawled within hours. It runs on the live site, so the pages are already online when it sends them. The key is public by design and lives in `client/pipeline/indexnow.js`, with a matching `client/public/<key>.txt`; to change it, change both. Google doesn't use IndexNow; it reads `sitemap.xml`.

Vercel runs `/api/cron/check-links` every Monday at 13:00 UTC. It checks each source link on every published verdict, skips pages that robots.txt disallows, and saves a report that shows up in `/admin`. It needs `CRON_SECRET`.

## Replacing a verdict that other pages cite

1. Open the draft in `/admin`. Above the Publish button it lists the live pages that need rewriting, each with its command.
2. Publish the draft. It shows as on hold, and the current version stays on the site.
3. Run the listed commands in `client/` (each is a paid AI call). They read the approved version from the outbox, not the live one.
4. Approve the new pages in `/admin`. When the last one is approved, the verdict and all of its pages go live together at the next update.

If approved pages written from the current version are still waiting to go live, `/admin` refuses the new verdict until they are live. The check is in `client/pipeline/dependents.js`. The build's own citation check (`npm run check:verdicts`) is unchanged.

## Unpublishing a verdict

1. Delete `client/src/data/verdicts/<slug>.json` (and `client/public/images/reviews/<slug>/` if it was only for that verdict) on `main`, then push. Vercel redeploys.
2. In `buying-verdict-drafts`, open `drafts/<id>.json` and set `"status": "pending"`. Remove `approvedAt`, `publishedTo`, `factCheckConfirmed` and `imageUsed`.

## Domain and email

- `buyingverdict.com` uses Vercel's DNS (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`). `www.buyingverdict.com` and `thebuyingtimes.vercel.app` redirect to it with a 308.
- Email `hello@buyingverdict.com` runs on Zoho Mail Lite. The Zoho verification TXT, SPF, DKIM and MX records are in Vercel DNS.
- The contact form sends through `smtp.zoho.com:465`.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `/admin` says "Admin is not configured" | Add `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` in Vercel, then redeploy. |
| `/admin` says `GITHUB_TOKEN is not set in Vercel` | Add `GITHUB_TOKEN`, `DRAFTS_REPO`, `SITE_REPO` and `SITE_BRANCH` in Vercel, then redeploy. |
| Contact form says email isn't configured | Check the `EMAIL_*` variables and `CONTACT_TO` in Vercel. |
| Approve fails with a GitHub error | The token may have expired, or it lacks Contents write on both repos. Make a new fine-grained token. |
| A pipeline run costs more than expected | Check the per-step costs on the draft. Research is usually the biggest. Lower `maxSearches`, `maxFetches` or `fetchTokens` in `pipeline/config.js`, or lower `QUEUE_MAX_USD`. |
| The scheduled queue never runs | Check `~/Library/Logs/buying-verdict-queue.log`. Run it once with `launchctl kickstart gui/$(id -u)/com.buyingverdict.queue`. |
| A build fails with `✗ <file>.json` | Run `npm run check:verdicts` in `client/` and fix the problems it lists. |
