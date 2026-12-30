# Tests

The project has **167 automated tests** in `client/tests/`. They use Node's built-in test runner (`node:test`), so no extra test framework is needed.

```bash
cd client
npm test
```

The tests run in a few seconds. They make **no network calls, need no API keys and cost nothing**: Claude, Gemini, YouTube and every website are replaced with fakes (see [Fakes](#fakes) below).

| File | Tests | What it covers |
| --- | --- | --- |
| `tests/pipeline.test.js` | 30 | The AI verdict pipeline, the publish gate, draft approval, admin sessions, link safety |
| `tests/evidence.test.js` | 18 | Which comments are read and counted, reported failures, review page notes, publishers, recalls, runs that crash |
| `tests/putLive.test.js` | 12 | One commit per update, holding back verdicts that would break live pages, on hold |
| `tests/admin.test.js` | 11 | How `/admin` describes drafts, and editing a live page |
| `tests/pages.test.js` | 10 | Canonical addresses, structured data, 404s, redirects, internal links and the first price button |
| `tests/bestUse.test.js` | 8 | Best-for rankings: citations, ranking order, approval, page addresses |
| `tests/titles.test.js` | 8 | Page titles and descriptions fit search results |
| `tests/ownerVideos.test.js` | 7 | Owner videos show the exact model: block list, model and release-date checks |
| `tests/queue.test.js` | 7 | The "To research" queue and its spending cap |
| `tests/autofix.test.js` | 6 | Automatic fixes, removal of unconfirmed claims, re-checking a draft |
| `tests/problems.test.js` | 6 | Common problems pages |
| `tests/scoring.test.js` | 6 | The score, labels and confidence |
| `tests/compare.test.js` | 5 | Comparison articles |
| `tests/related.test.js` | 5 | Related reading on verdict pages |
| `tests/search.test.js` | 5 | Site search and the product finder |
| `tests/queueConflicts.test.js` | 4 | Several queue changes at once (GitHub 409 conflicts) |
| `tests/security.test.js` | 4 | Rate limiting, contact form spam protection, admin sign-in limits |
| `tests/analytics.test.js` | 3 | Store click tracking |
| `tests/photo.test.js` | 3 | Product photo sizes, and keeping the prerendered page at its own address |
| `tests/alternatives.test.js` | 2 | Links to alternatives |
| `tests/redirects.test.js` | 2 | Redirects for retired and replaced products |
| `tests/scout.test.js` | 2 | The check for enough expert reviews |
| `tests/siteData.test.js` | 2 | Server functions find the site data from any working directory |
| `tests/indexnow.test.js` | 1 | New and updated verdicts are sent to IndexNow |

The main groups are explained below.

---

## Pipeline, review and safety (`pipeline.test.js`)

### Cost tracking
**1. cost: Opus 5.5 prices plus web searches**
Every run logs what it spent. This checks the price math for Claude (input tokens, output tokens, web searches) and Gemini, that the cost log adds entries up correctly, and that an unknown model is priced like the main model, never as free. That way a run can't look cheaper than it was.

### Respecting websites
**2. robots.txt: longest rule wins, Claude agents and \* both count**
The pipeline only uses pages a site allows. This checks the robots.txt parser: the most specific rule wins (`Allow: /private/ok` beats `Disallow: /private/`), and rules for Claude's crawler and for all crawlers (`*`) both apply.

**13. link check reports broken links and skips robots-disallowed ones**
The link checker for published verdicts reports a dead source link (404), retries with GET when a site refuses HEAD requests, and doesn't fetch pages that robots.txt blocks.

### Admin sign-in
**3. admin session: valid, expired, tampered, wrong secret**
The `/admin` session cookie is signed. This checks that a fresh session works, and that a session is refused once it expires (after 8 hours), if anyone edits it, or if it was signed with a different secret. It also checks that a too-short secret is refused, password comparison, and reading the cookie from a request.

### The publish gate (quality rules)
A verdict can't be published unless it has enough evidence behind it.

**4. gate: the published JBL verdict is valid; with thin owner data it would not pass**
The live JBL Charge 5 verdict passes every format check. With its owner count set to 9, the gate refuses it and says 20 owner opinions are needed. The count is set in the test because the live page changes when verdicts are rebuilt.

**5. owner stats: only owner opinions count; share hidden below 20**
Only comments classified as real owner opinions are counted, plus owner review videos. The "% positive" figure is hidden below 20 opinions, so a small sample is never shown as a percentage.

**9. gate: a draft with thin owner data cannot be approved**
If an editor cuts a draft down to 3 owner opinions, approving it fails with a clear error and nothing is published.

### The pipeline end to end
**7. pipeline end to end with fakes: valid draft, robots-blocked source dropped, cost logged**
Runs the whole pipeline (research, owner data, analysis, writing, fact-check) on a made-up product, "Acme Speaker 2". It checks that:
- the draft is valid, pending review, and ready for the gate
- a source blocked by robots.txt is dropped, and the draft notes that it was
- owner opinions and reliability problems are counted correctly
- the cost is logged, including the Gemini step
- every Claude call uses the configured model, with a fallback and an explicit effort level
- research never searches Amazon or Reddit

**8. pipeline: thin owner data stops before the writing steps and reports what it spent**
If there isn't enough owner data, the run stops early, before the expensive writing step, and the error reports what was already spent.

**6. slugify**
Product names become clean URLs: `MacBook Air 15-inch (M4, 2025)` becomes `macbook-air-15-inch-m4-2025`.

### Security of content
**10. safety: only https links (or #sections) are allowed, and prompt data cannot close a tag**
Links like `javascript:alert(1)` or plain `http://` are rejected in sources and Amazon links. Text pulled from websites is escaped before it goes into a prompt, so a page can't break out of its section and slip instructions to the AI (prompt injection).

**11. photo links: only public https hosts**
Product photo URLs must be public https addresses. The test rejects `http://`, `localhost`, private network addresses (`192.168.x.x`, `[::1]`), URLs with a username and password, unusual ports and `file://` paths, so the server can't be tricked into fetching internal resources (SSRF).

### Editor review
**12. review: fact-check errors block until the editor confirms; approve publishes; reject**
This walks through the `/admin` review flow:
- a fact-check error blocks approval until the editor confirms it
- approval also needs a product photo
- an edit that adds first-person claims ("I tested it…") is flagged and blocks approval, since the site never claims to have tested a product
- once fixed, approving publishes the verdict with the editor's text, the photo and its credit, and the approval date
- an approved draft can't be rejected, and a different draft can be rejected with a reason


### Added later (numbered after the original 22)

**23. cost: Haiku 5.5 short and long prompt rates, cache reads**
Haiku 5.5 is billed at its higher rate when an average prompt is over 100K tokens, and cache reads and writes are priced separately.

**24. photo link from the editor: checked like the pipeline photo, then approvable**
The /admin "Add photo" link runs the same checks as the pipeline photo (public https host, robots.txt, a real image of usable size), is refused on drafts that aren't pending, and is saved as the editor's photo.

**25. score check: a missed published score is corrected from the page, and the editor is told**
Like SoundGuys in the first Haiku run: the research notes say "mixed" with no score, but the review page prints 8.6/10. The verdict uses 8.6/10 (marked as published), and the editor gets a warning saying what changed. It doesn't block approval.

**26. score check: a page that cannot be checked blocks approval until the editor confirms**
If the review page can't be read, the score becomes a fact-check error ("Expert score not verified"). Approval is refused until the editor ticks that they checked it.

**27. score check: the printed text must contain the number; bad answers are not trusted**
A score is only accepted if the text copied from the page contains it ("4.5 out of 5 stars" for 4.5/5; "8,6/10" also works). A number with no matching text, a page that didn't load, or a malformed answer all count as not verified.
---

**28. review: a rebuilt verdict keeps the editor's first-hand notes and photo credit already on the site**
The pipeline never writes first-hand notes. Approving a new draft for a page that's already live keeps that page's editor notes, photo credit and original publish date.

**29. photo type: decided by the file itself when the server says octet-stream**
A JPEG sent as a generic download is accepted, and a real WebP is accepted and saved as JPEG. An HTML page is refused whatever its label says, and so is a fake WebP.

**30. owner videos: titles match on the words that name the product, not the shop title**
"Apple MacBook Air 15-inch M4 (2025)" is reduced to apple, macbook, air, m4, so "M4 MacBook Air 3 months later" counts and "iPad Air M2" doesn't. Hyphens are ignored (WH-1000XM5 = WH1000XM5), and a different model (XM4) doesn't match.

**31. queue: an optional slug rebuilds an existing page under its own address** (in `queue.test.js`)
A queued product can name an existing page's address, so a rebuild keeps its URL, photo and editor notes. Bad slugs are refused.

**32. photo quality: transparent backgrounds go on white, small images are refused, nothing is enlarged**
A dark product on a see-through background comes out on white (JPEG would otherwise make it black), a 1000×800 image isn't enlarged, and a 600×500 image is refused because it's under 800px on the long side.

**33. research: sites that disallow Claude are blocked up front and not suggested**
Review sites whose robots.txt disallows Claude (CNET, Wired, Serious Eats and others) are in the search and fetch blocklist, and the research prompt lists them as unusable while pointing at sites that allow it (RTINGS and others).

**34. score check: star ratings drawn as images are read from the page's data**
A Tom's Guide-style page shows its 4/5 only as a star image, but states it in its review data (schema.org JSON-LD). The check reads that, so the score is confirmed instead of sent to the editor. Microdata and a star image's label ("4.5 out of 5 stars") also count. Readers' ratings (aggregateRating), pages that rate several products, and broken data never count. The page is fetched only where robots.txt allows.

**38. expert reviews: pages that average other people's reviews are never used**
Known aggregators (HiFiRated, whose "4.5 / 5" was the average of four YouTube reviews) are blocked from research. Any other page the score check finds is a summary is removed from the expert reviews, the editor is told, and if fewer than 3 experts are left the run stops before the writing steps.

## Research queue (`queue.test.js`)

The queue holds products waiting for a draft, and runs them on a schedule with a spending cap.

**14. queue: validates name and ASIN, rejects duplicates**
A bad Amazon ASIN is refused, names and ASINs are cleaned up (trimmed, upper-case), and a product that's already queued can't be added twice.

**15. queue: runs oldest first, up to the batch size, and records results**
Products run in the order they were added, only as many as the batch size allows, and each one is marked done with its draft saved.

**16. queue: stops at the spending cap and marks failures**
Once a run passes the dollar cap, the rest wait for next time. A product whose run fails (for example a YouTube API error) is marked *failed* instead of retrying forever.

**17. queue: skips a product that would pass the cap, and re-queues items stuck as running**
A product isn't started if it would push spending over the cap. A product left as *running* by a crash goes back in the queue after a timeout.

**18. queue: remove**
A product can be removed from the queue. Removing it twice is not an error (a double click, or two tabs).

---

## Security (`security.test.js`)

**19. rate limiter allows up to the limit per key, then resets after the window**
The shared rate limiter allows a set number of requests per visitor, blocks the next one, counts each visitor separately, and resets after the time window. It also reads the visitor's real IP from the proxy header.

**20. contact form: honeypot and too-fast submissions are dropped quietly**
Bots that fill the hidden "website" field, or submit faster than a person could type, get a normal "success" reply, but no email is sent. That way they don't learn they were caught.

**21. contact form: 3 messages per 10 minutes per IP**
The fourth message from the same address within 10 minutes is refused with `429 Too Many Requests`.

**22. admin sign-in: short passwords refused, attempts limited**
The admin login won't work if the configured password is too short. A correct login sets a secure cookie (`HttpOnly; Secure; SameSite=Strict`). After 5 attempts from one address within 15 minutes, the next is refused with `429`, which slows down password guessing.

## Editor page (`admin.test.js`)

The editor page turns draft data into plain words. These check that mapping (`src/pages/admin/status.js`).

**35. admin: drafts land in the right tab, and an approved draft never says it can't be published**

**36. admin: the checklist puts problems in plain words** (an unconfirmed expert score becomes a tick box with a link to the review; a short evidence count says exactly how many were found and needed)

**37. admin: stopped runs and photos** (why a run stopped, in one line; which photo a card shows)

**39. admin: a run stopped after removing summary pages reads plainly**

**40. YouTube quota: searches are cached, stop early, and a used-up quota stops the run before research spends**
YouTube's free quota (10,000 units a day; a search costs 100) limits how many products run a day. Searches are cached on disk for two weeks, so a retry costs no search quota; searching stops once the videos found hold enough comments to read, and all 4 searches run when they don't; and when the quota is used up the run stops before any Claude call, with a clear message.

**41. queue: a used-up YouTube quota puts the product back and stops the run**
The product goes back to "queued" (nothing was spent), and the products after it aren't tried, because they would hit the same limit.

**42. indexnow: sends only recently approved verdicts, with the key the site serves**
The daily IndexNow cron sends verdicts approved or updated in the last two days (plus /reviews and the home page), sends nothing when there is nothing new, uses the key that `public/<key>.txt` serves, and reports a refusal instead of hiding it.

**43. admin: "I can't check this score" stops showing and counting it**
The review stays listed without a score, the item becomes a note, a note warns if the text still quotes the number, and the gate blocks publishing when fewer than 3 scored reviews are left.

**44. sources: a page that is both a review and a spec source keeps its expert id**
Otherwise the reviewer's opinions get credited to "specs" (it happened on the Bose QC Ultra draft).

**45. fixes: duplicate sources are merged automatically; suggested fixes and in-place edits clear their items**
Covers reading the item from the fact-check's "where", the automatic merge (and that it never touches other items), "Apply suggested fix", and editing a spec row by hand (empty text and unknown sources are refused).

**46. verdict page: "How we got it" never repeats "Editor reading of the review"**

**47. edit live page: copies what is live into a draft, any line can be edited, and approving updates the same page**
One open copy per product; only sentence and spec paths can be edited; approving keeps the first publish date and the editor's notes, and the copied-from draft leaves the Live tab.

**48. research: deal posts are not reviews, and per-feature scores (RTINGS) are not an overall score**
A "goes on sale for Cyber Monday" post is dropped; real review URLs are kept. In /admin, "use the review's wording" turns a score into an editor reading that still counts.

## The editor never reads a review (`autofix.test.js`)

**49. auto-fix: fixes a second check agrees with are applied, the unconfirmed is removed, nothing is left to read**

**50. auto-fix: a doubted fix is removed instead; emptying a required section (or an unfixable summary) stops the draft**

**51. auto-fix: which items are fix candidates** (sentences, spec rows and summaries; never scores)

**52. research: RTINGS is not used**

**53. draft page: only scores are decisions, each with a recommended choice; the choices are applied together**

**54. re-check: settles items, keeps the editor's actions, adds the cost, and can stop a draft**

## Queue changes at the same time (`queueConflicts.test.js`)

GitHub refuses a save whose version (sha) isn't the latest: it happens when two changes overlap, or when a read right after a save still shows the old file. These tests use a fake GitHub that behaves that way.

**55. queue conflicts: a save GitHub refuses (409, out-of-date read) is retried from a fresh read**

**56. queue conflicts: several dismisses at once all land, and none undoes another**
Five Dismiss clicks at once plus a repeat click: all five are removed, the repeat is harmless, and "Dismiss all" removes a list in one save.

**57. queue conflicts: an add and a remove at the same time both land**

**58. queue conflicts: only sha mismatches are retried**
Other errors (bad credentials, invalid requests) fail straight away.

To preview the editor page without keys, put draft JSON files (and an optional `queue.json`) in a folder and run `ADMIN_MOCK_DIR=/path/to/folder npm run admin:preview`. It only works on the dev server and is never part of the build.

## Common problems pages (`problems.test.js`)

All with a fake Claude, so no cost.

- **One call, no web searches, clean draft**: the writer sees only the one verdict, with its own source ids, and the draft has no issues.
- **Made-up citations, owner counts and numbers are caught**: a citation to `o99`, "about 37 owners" (no such count in the verdict) and "12% of units" each block publishing.
- **First-person claims are refused**: "in our testing" blocks it; a reviewer's words in quotation marks don't.
- **The gate**: fewer than 3 complaints and problems, or too few owner opinions, stops the run before any API call.
- **Approve and reject**: a product without a live verdict can't be published; approving commits the page once; a draft can be rejected with a reason.
- **Sources, title and IndexNow**: sources are numbered in citation order, titles fit in 65 characters, and freshly approved problem pages are sent to IndexNow.

## Evidence and scoring (`evidence.test.js`, `scoring.test.js`)

- **A fair sample of comments**: the order is random but always the same, videos take turns, and every page of comments is read except the channel's own.
- **Limits**: reading stops at 200 owners or 2,400 comments, one video gives at most 50 owners, and a person, or a comment downloaded twice, counts once.
- **The right product**: the comment sorter is told the title of the video each comment was posted on.
- **Failures**: the second read can lower a failure claim, never add or raise one.
- **Videos and searches**: long-term reviews get at most 3 of the 8 places, searching stops when there are enough comments, and a model number stays in the search while a size doesn't.
- **Reviews**: too few reviews means one more search, a live page's reviews are read again first, and sites with the same owner count as one publisher.
- **Checked against the page**: numbers and quotes must be printed on the review page, and a warning with an agreed fix is corrected, never removed.
- **Recalls**: only the exact model counts, and a failed lookup is reported.
- **Crashed runs** pick up after the last finished step.
- **Labels and confidence**: thin evidence lowers the confidence, not the label, and a recalled product is never a Buy.

## Search and product finder (`search.test.js`)

- **The index covers every kind of page**: verdicts, Best guides, comparisons and problem pages.
- **Search finds things**: model numbers with or without the dash ("xm5", "WH1000XM6"), brands, product types (the Best guide comes first), comparisons and problem pages; nonsense and empty searches return nothing.
- **Only types with 3+ verdicts and an approved ranking** are offered.
- **Results** are the products rated a decent fit or better for the use, best fit first, then by the chosen priority, each with its first reason, and stop at 3.
- **Click tracking** knows the finder and search pages.

## Batched publishing (`putLive.test.js`)

These use a fake GitHub with both repos (contents API and Git Data API) that counts commits to the site's `main`, since each one is a Vercel deploy.

- **Approvals wait, then go live in one commit**: approving a photo, a verdict, a problems page and a comparison makes no commit to the site; put-live commits all four in one commit, empties the outbox, and a second put-live with nothing waiting commits nothing. The next approval step already sees an approved verdict before it is live.
- **A PR merged mid-way is kept**: if `main` moves between reading it and moving it, the commit is rebuilt on the new tip.
- **An item approved again while put-live runs** stays in the outbox and goes out at the next update.
- **A verdict that would break live pages waits**: a rebuilt verdict whose live comparison, problems page or ranking cites a missing or different source is held with its photo while everything else goes live. Pages rewritten for it wait with it, and when all are rewritten they go live in one commit. Holding one verdict also holds pages (and verdicts) that depend on it.
- **Approving is refused** while approved pages written from the current version still wait.
- **On hold**: a held verdict or problems page can't be approved until released; put-live skips an approved item that was put on hold (and its photo) while the rest goes live, and an older draft's hold doesn't affect a newer draft.
- **Names and wording**: outbox file names are parsed strictly, and the commit message and `/admin` text count each kind.
- **`vercel.json`** deploys `main` only and runs put-live before IndexNow.

## Best for a use pages (`bestUse.test.js`)

These use the real AI rankings written on 2026-12-17, kept in `tests/fixtures/useFit-*.json`, and the verdicts they were written from (`tests/fixtures/verdicts.json`), so publishing new content can't break them.

- **The real rankings pass every check**: citations, numbers, every product and use rated.
- **Bad rankings are refused**: a made-up source id, a number not in the verdict, a first-person claim ("We tested…", any capitalization), a product left unrated, a product of another type, a missing use, a rating outside 1 to 5.
- **Ranked by fit for the use, not overall score**: picks are rated 3 or more, ranked by rating then overall score; products rated 1 or 2 are listed apart; a page needs 3 picks; no approved ranking, no pages.
- **One call per type, approved as a whole**: no web searches, saved as a pending draft, approval re-checks against the verdicts live now and refuses a citation a verdict no longer has, and the cost estimate the budget check uses is in range.
- **Out of date**: a verdict added or updated after the ranking marks it out of date.
- **Slugs, tracking and IndexNow**: addresses are unique, clicks count as `best_use`, and a page is sent to IndexNow when one of its picks or its ranking is fresh.
- **Folded types**: only headphones have separate use pages; for the others every link points to a section of `/best/<type>`, IndexNow gets that page once, and all sections share one numbered source list.

## Titles and descriptions (`titles.test.js`)

Verdict, comparison and Best page titles stay within 65 characters, for every published verdict and comparison, and are shortened in a fixed order. Meta descriptions end at a sentence, or between words with an ellipsis.

## Pages and addresses (`pages.test.js`)

Renders every page the build writes, without a build.

- **Sitemap pages** are their own canonical address, indexable, with one title.
- **Structured data** has no `Product`, `Review` or `Rating`, and the build stops on one.
- **404 page and app shell** are `noindex` and don't carry the home page's title or canonical. Only `/admin` and `/search` open the app shell.
- **Unlisted pages** (old reviews, empty categories) work, are `noindex` and stay out of the sitemap.
- **Redirects**: no source is a live page and every target is one. The use pages dropped for air fryers each have a temporary redirect.
- **Links**: every internal link leads to a page, and every `#part` exists on it.
- **Price buttons**: on every verdict and comparison the affiliate disclosure comes before the first store link, and a comparison's first store link is in its best pick box.

---

## Fakes

`tests/fakes.js` replaces every outside service so the tests are fast, free and give the same result every time:

- **`fakeClaude`**: recognizes each pipeline step by its prompt and returns a fixed answer. Tests can choose which comments count as owner opinions, which fact-check issues come back, and what each review page "says" in the score check (by default, exactly what the research notes say).
- **`fakeGemini`**: returns fixed notes for owner videos.
- **`fakeFetch`**: stands in for YouTube, robots.txt files and the manufacturer's press image (a real 800×600 JPEG made with Jimp), including one site (`blocked.test`) whose robots.txt blocks the pipeline.
- **`memoryStore`**: stands in for the private drafts repo and the site repo. It records what would be committed: drafts, published verdicts and photos.

Claude's fake answers include token counts, so the cost logging is tested too.

## Other checks

- `npm run lint`: ESLint over the whole client.
- `npm run check:verdicts`: checks every published verdict file for required fields, claims tied to listed sources and short quotes. It also runs automatically before every build.
- `npm run build`: builds the site and prerenders every page, so a broken page fails the build.

Run `npx eslint .`, `npm test` and `npm run build` (in `client/`) before opening a pull request.
