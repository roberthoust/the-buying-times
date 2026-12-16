# Editor guide

`/admin` (https://buyingverdict.com/admin) is where the editor reviews AI drafts. Nothing goes live without an approval here. Search engines are told not to index this page.

## Sign in

Use `ADMIN_PASSWORD`. Sign-in lasts 8 hours. Each address gets 5 sign-in attempts per 15 minutes, and a wrong password waits a second before answering.

## Research queue ("To research")

1. Add a product with its name and Amazon ASIN, plus an optional note.
2. Run `npm run queue` on the Mac, or let the schedule run it (Mondays and Thursdays at 9:00, see [OPERATIONS.md](OPERATIONS.md)).
3. Each product becomes a draft, or is marked failed with the reason and what it cost.

The queue holds up to 50 products and refuses duplicates.

## Reviewing a draft

Each draft shows:

- **Gate:** ready, or the reasons it isn't (too few sources, format problems, fact-check errors)
- **Counts, score and label**: expert reviews, owner opinions and the score calculated from the sources
- **Fact-check issues**, marked as errors or warnings. Expert scores the score check corrected are warnings; scores it couldn't check are errors (open the review and check the score before ticking that you checked it)
- **Expert scores**: every expert's score, whether the outlet published it or it was estimated from the review text, and whether it matched the review page
- **Notes**, such as sources dropped by robots.txt, or Gemini or photo problems
- **Cost**, in total and per step
- **Product photo**, with its credit and source page
- The full verdict, which you can edit

### The draft page

You never have to read a review. The checks do that:
- **Fixed automatically:** a sentence or spec that says more than its sources is corrected when a second, separate check re-reads the sources and agrees.
- **Removed automatically:** anything no readable source confirms (paywalled or unreadable pages) is taken off the page.
- **Stopped:** if removing would empty a required section (Best for, Skip if, What experts say), or leave fewer than 3 expert reviews used, the draft goes to the **Stopped** tab with a one-line reason instead of to you. Rebuild it or dismiss it there.

What's left is one box, **What you need to do**, with only real decisions:
- **Expert scores** we couldn't read on the review page: keep it, use how the review sounds, or don't use it. The recommended choice is already picked, with a one-line reason; "Why?" shows the details.
- **The product photo:** use the one found, or add another.

Then one green **Publish** button: it saves your choices and puts the page live in about 2 minutes. Everything handled automatically is one folded line ("✓ 22 things were checked and handled automatically. Show"). The visitor preview and the extra tools (change a sentence, expert scores, re-check) are folded below.

**Re-check this draft** (in More tools, about $0.15–0.45) runs the fact-check and these rules again on an older draft. Your Mac runs it at its next scheduled run, or right away with `npm run recheck`.

**RTINGS is no longer used** for research: its reviews are members-only, so their claims can't be checked.

### Checklist before approving

- Does the summary match the sources? Open a few source links.
- Are quotes short, with at most one per source?
- Does the page avoid claiming that anyone tested or owned the product? Your own first-hand notes are fine, labeled as yours.
- Is the photo the right product and an official image?
- Is the Buy / Consider / Skip label fair given the sources?

## Actions

| Action | What happens |
| --- | --- |
| **Add photo** | Paste the link of the manufacturer's own product image (.jpg, .png or .webp), and optionally the page it's on. The server downloads it with the same checks as the pipeline's photo: public https host only, robots.txt, a real JPEG, PNG or WebP at least 800px on its long side, shrunk (never enlarged) to fit 1200×1200, with any transparent background put on white. It replaces the draft's suggested photo; you still tick "Use this photo" when approving. |
| **Apply suggested fix** | Shown under a check item when there's a ready fix: the fact-check's corrected wording (before → after, with its sources), or "listed twice" when one page is both a review and a spec source. One click applies it; the checks run again and the item becomes a note. |
| **Edit this sentence / spec yourself** | Opens only that sentence (or spec row) with a list of the draft's sources to tick. Save, and the checks run again; the item becomes a note saying you edited it. No JSON. |
| **The review shows a different score** | Type the score the review prints (e.g. 4 out of 5). The verdict score is recalculated. |
| **I can't check this score** | Two choices. **Use the review's wording**: pick how it sounds (Recommends, Mixed…) and it counts as an estimated score, for reviews with no overall score you can see (RTINGS only scores separate features). **Don't use this score**: for a page that isn't a real review of this product (a deals post). The review stays in the source list, marked "Score not shown"; its score no longer counts. If fewer than 3 scored reviews are left, the draft can't be published. A note warns if the text still quotes the number. |
| **Change any sentence or spec** | On every pending draft: lists each line of the page with an **Edit** button (wording and sources), plus **Change** / **Don't use** next to each expert score. No JSON. |
| **Edit the live page** | On a published verdict (Live tab). Copies what's live into a new draft with all the buttons above. Approve it to update the live page (same address; the first publish date, your notes and the photo stay), or Reject to drop the changes. Opening it again returns the same copy. |
| **Edit** | Saves your changes to the verdict JSON. The schema, honesty checks and gate run again right away. The slug can't change. |
| **Approve** | Allowed only when the gate is ready. If there are fact-check errors, you must tick that you checked them. With "Use this photo", the photo is published first. Then the verdict is committed to `main` and the site redeploys in about a minute. |
| **Reject** | Marks the draft rejected, with an optional reason. Nothing is published. |

Only a *pending* draft can be edited, approved or rejected. Re-approving a product that's already live keeps its original publish date and sets the update date to today. Every rule here is enforced on the server (`pipeline/review.js`), not only by the buttons.

A new product can't be approved without a photo unless it already has one on the site. If the pipeline found none, use **Add photo**.

## Unpublishing

There is no unpublish button yet. To take a verdict down, delete `client/src/data/verdicts/<slug>.json` on `main` and set the draft back to `pending` in the drafts repo. See [OPERATIONS.md](OPERATIONS.md).

## Link report

The weekly link check's results appear in `/admin`. Fix or replace broken sources by editing and re-approving the verdict.
