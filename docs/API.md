# API reference

For how the editor uses these endpoints through `/admin`, see the [Editor guide](EDITOR-GUIDE.md).

All endpoints are Vercel serverless functions in `client/api/`. They take and return JSON. Admin endpoints answer `401` without a valid session cookie and send `Cache-Control: no-store`.

### `POST /api/contact`
Sends a contact form message by email (Nodemailer, through Zoho SMTP or Gmail).

| Body field | Notes |
| --- | --- |
| `name` | Required, up to 100 characters |
| `email` | Required, must look like an email address |
| `message` | Required, up to 5,000 characters |
| `website` | Honeypot. Real visitors leave it empty |
| `elapsedMs` | How long the form was open. Under 3 seconds counts as a bot |

| Response | When |
| --- | --- |
| `200 { success: true }` | Sent, or quietly dropped as spam (bots aren't told) |
| `400` | Missing or invalid fields |
| `405` | Method other than POST |
| `429` | More than 3 messages in 10 minutes from one IP |
| `500` | Email not configured, or sending failed |

### `/api/admin/session`
| Method | Does |
| --- | --- |
| `GET` | `{ signedIn: true \| false }` |
| `POST { password }` | Signs in and sets the `bv_admin` cookie. `401` for a wrong password (after a 1-second delay), `429` after 5 tries in 15 minutes from one IP, `500` if the admin isn't configured or the configured password is under 16 characters |
| `DELETE` | Signs out (clears the cookie) |

### `/api/admin/drafts` (editor only)
| Request | Does |
| --- | --- |
| `GET` | `{ store, drafts: [summary], linkReport }` |
| `GET ?id=<id>` | One full draft |
| `GET ?id=<id>&image=1` | The draft's suggested photo (JPEG) |
| `POST { id, action: "edit", verdict }` | Saves the editor's changes and re-runs the checks |
| `POST { id, action: "approve", confirmFactCheck, useImage }` | Publishes if the gate is met. `422` with `gate` if not, `409` if the draft is not pending |
| `POST { id, action: "reject", reason }` | Rejects the draft |
| `POST { id, action: "hold", reason }` | Puts a pending draft, or an approved one that isn't live yet, on hold. `400` without a reason, `409` if it's already live |
| `POST { id, action: "release" }` | Ends the hold. Approving a held draft returns `409` |

### `/api/admin/queue` (editor only)
| Request | Does |
| --- | --- |
| `GET` | `{ queue: [items] }` |
| `POST { name, asin, note }` | Adds a product. `400` for a bad name or ASIN, `409` if it's already queued or the queue is full (50) |
| `DELETE ?id=<id>` | Removes a product. `409` if it's running right now |

### `/api/admin/problems` (editor only)
| Request | Does |
| --- | --- |
| `GET` | `{ problems: [drafts] }`: every "common problems" draft, newest first |
| `POST { id, action: "approve" }` | Publishes it. `409` if the verdict isn't live, a citation, owner count or number doesn't check out, or the draft is not pending |
| `POST { id, action: "reject", reason }` | Rejects the draft |
| `POST { id, action: "hold", reason }`, `POST { id, action: "release" }` | The same as for verdict drafts |

### `/api/admin/put-live` (editor only)
- `GET` returns `{ waiting: [{ kind, slug }], held, last }`: approved files in the drafts repo's `outbox/` that go live next, the ones held back (a verdict has `breaks: [{ kind, slug, sources }]`, the live pages it would break; an item the editor put on hold has `hold: <reason>`; its photo and pages have `because: <verdict slug>`), and the last put-live report.
- `POST` commits everything waiting to `main` in one commit through the GitHub Git Data API (blobs, one tree, one commit, then the branch moves). If `main` moved in between, it builds the commit again on the new tip. Held items stay in the outbox. It returns `{ committed, commit, items, held }`. Files approved again while it ran stay in the outbox for the next update.

### `GET /api/cron/put-live`
Called by Vercel Cron every day at 13:00 UTC, before the IndexNow cron. It requires `Authorization: Bearer <CRON_SECRET>` and does the same as `POST /api/admin/put-live`.

### `GET /api/cron/indexnow`
Called by Vercel Cron every day at 15:00 UTC. It requires `Authorization: Bearer <CRON_SECRET>`. It sends the verdicts approved or updated in the last two days, plus `/reviews` and the home page, and any `/problems/<slug>` page approved or updated in the same window, to IndexNow (Bing, Yandex, Seznam, Naver; Bing also feeds DuckDuckGo, Yahoo and ChatGPT search). It returns the URLs it sent; 502 if IndexNow refused them.

### `GET /api/cron/check-links`
Called by Vercel Cron every Monday at 13:00 UTC (`vercel.json`). It requires `Authorization: Bearer <CRON_SECRET>`, which Vercel sends automatically. It checks every source link on the published verdicts and saves the report to the drafts repo. It can run for up to 300 seconds.

## Where the data goes

The admin API reads and writes through `pipeline/store.js`:

| Data | GitHub store (production) | Local store (no `GITHUB_TOKEN`) |
| --- | --- | --- |
| Draft | `DRAFTS_REPO`: `drafts/<id>.json` | `client/.drafts/<id>.json` |
| Draft photo | `DRAFTS_REPO`: `drafts/<id>.jpg` | `client/.drafts/<id>.jpg` |
| Queue | `DRAFTS_REPO`: `queue.json` | `client/.drafts/queue.state` |
| Problems page draft | `DRAFTS_REPO`: `problems/<id>.json` | `client/.drafts/problems/<id>.json` |
| Published problems page | `SITE_REPO@main`: `client/src/data/problems/<slug>.json` | written into `client/src/data/problems/` |
| Link report | `DRAFTS_REPO`: `reports/link-check.json` | `client/.drafts/link-check.report` |
| Published verdict | `SITE_REPO@main`: `client/src/data/verdicts/<slug>.json` | written into `client/src/data/verdicts/` |
| Published photo | `SITE_REPO@main`: `client/public/images/reviews/<slug>/cover.jpg` | written into `client/public/images/reviews/` |

On Vercel, a missing `GITHUB_TOKEN` is an error (`500`) instead of a silent fallback to local files.
