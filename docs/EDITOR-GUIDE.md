# Editor guide

`/admin` (https://buyingverdict.com/admin) is where the editor approves or rejects AI drafts. Nothing goes live without an approval here. Search engines are told not to index this page.

## Sign in

Use `ADMIN_PASSWORD`. Sign-in lasts 8 hours. Each address gets 5 sign-in attempts per 15 minutes, and a wrong password waits a second before answering.

## Research queue ("To research")

1. Type the product name and press **Check reviews**. It says how many big review sites tested that exact model (it needs 3), and whether a newer model replaced it. If it finds fewer than 3, try the newer model instead; the button then reads "Add anyway".
   Then open the product on Amazon and make sure it shows a price, and add it with its ASIN, plus an optional note.
2. Run `npm run queue` on the Mac, or let the schedule run it (Mondays and Thursdays at 9:00, see [OPERATIONS.md](OPERATIONS.md)).
3. Each product becomes a draft, or is marked failed with the reason and what it cost.

The queue holds up to 50 products and refuses duplicates.

The pipeline researches each product by its **name** and uses the ASIN only for the buy button, so it can't tell when an ASIN belongs to a different product. Each queue item and each draft has an **Open on Amazon** link (without the affiliate tag) so you can check it in one click. The add form shows the same link as soon as you type a valid code.

## Reviewing a draft

Each draft shows its photo, score and label (Buy / Consider / Skip), and how many expert reviews and owner opinions it rests on. Below that is the draft page described here.

### The draft page

You never have to read a review. The checks do that:
- **Fixed automatically:** a sentence or spec that says more than its sources is corrected when a second, separate check re-reads the sources and agrees.
- **Removed automatically:** anything no readable source confirms (paywalled or unreadable pages) is taken off the page.
- **Stopped:** if removing would empty a required section (Best for, Skip if, What experts say), or leave fewer than 3 expert reviews used, the draft goes to the **Stopped** tab with a one-line reason instead of to you. Rebuild it or dismiss it there.

What's left is one box, **What you need to do**, with only real decisions:
- **Expert scores** we couldn't read on the review page: keep it, use how the review sounds, or don't use it. The recommended choice is already picked, with a one-line reason; "Why?" shows the details.
- **The product photo:** use the one found, or add another.

Then one green **Publish** button: it saves your choices and approves the page. It goes live at the next update (see "Going live" below). Everything handled automatically is one folded line ("✓ 22 things were checked and handled automatically. Show"). The visitor preview and the extra tools (change a sentence, expert scores, re-check) are folded below.

**Re-check this draft** (in More tools, about $0.15–0.45) runs the fact-check and these rules again on an older draft. Your Mac runs it at its next scheduled run, or right away with `npm run recheck`.

**RTINGS is no longer used** for research: its reviews are members-only, so their claims can't be checked.

## Actions

| Action | What happens |
| --- | --- |
| **Publish** | Saves your choices in "What you need to do", then approves the verdict. It goes live with everything else approved at the next update. Allowed only when nothing blocks it and the draft has a photo. |
| **Save choices without publishing** | Saves your choices; the draft stays waiting. |
| **Reject** | Marks the draft rejected, with an optional reason. Nothing is published. |
| **Put on hold…** | For a verdict or problems page that shouldn't go live yet. It asks for a reason, shows "On hold", turns off Publish, and the site update skips it even if it was already approved. Edits still work. |
| **Release hold** | Ends the hold. A pending draft can be published again; one that was already approved goes live at the next update. |
| **Add photo** | Paste the link of the maker's own product image (.jpg, .png or .webp). The server downloads it with the same checks as the pipeline: public https host only, robots.txt, a real image at least 800px on its long side, shrunk to fit 1200×1200, any transparent background put on white. |
| **Change a sentence** (More tools) | Lists every line of the page with an **Edit** button (wording and sources). No JSON. |
| **Expert scores** (More tools) | Every expert's score and where it came from, with **Change** and **Don't use**. |
| **Re-check this draft** (More tools) | Runs the checks again with the newest rules, on your Mac. |
| **Edit the live page** | On a published verdict (Live tab). Copies what's live into a new draft; Publish it to update the same page (the first publish date, your notes and the photo stay), or Reject to drop the changes. |
| **Rebuild / Dismiss** (Stopped tab) | Rebuild puts the product back in the research queue; Dismiss rejects it. |
| **Edit the raw text** (Details, advanced) | The whole verdict as JSON. The checks run again when you save. |

Only a *pending* draft can be edited, approved or rejected. Re-approving a product that's already live keeps its original publish date and sets the update date to today. Every rule here is enforced on the server (`pipeline/review.js`), not only by the buttons.

A new product can't be approved without a photo unless it already has one on the site. If the pipeline found none, use **Add photo**.

## Going live

Publishing a verdict, photo, comparison or problem page approves it; it doesn't change the site on its own. The bar at the top of `/admin` lists what is approved but not on the site yet, and items show "Approved, goes live at the next update" until then.

Everything approved goes live together, in one site update:

- every day around 13:00 UTC, automatically, or
- when you press **Put live now** in that bar. The site updates about 2 minutes later.

Some new versions have to wait: if other live pages (a comparison, a problems page, a ranking) cite sources the new version doesn't have, it shows "on hold" and the old version stays up. The bar lists the pages to rewrite and the command for each. Approve those pages and everything goes live together.

Each site update is a Vercel deploy, and the free plan allows 100 a day. Approving ten things and pressing the button once is one deploy.

## Comparisons

The **Comparisons** tab lists "A vs B" articles waiting for approval. Open one to read it exactly as it will appear on the site, then **Publish comparison** or **Reject**. An article can't be published while one of its products has no live verdict, or if it cites a source neither verdict lists. To get a new article, run `npm run compare -- <slug-a> <slug-b>` on the Mac, using the slugs from the verdict page addresses.

## Problem pages

The **Problem pages** tab lists "common problems" articles waiting for approval, one per product. Open one to read it exactly as it will appear at `/problems/<slug>`, then **Publish problems page** or **Reject**. Check that each problem matches what the verdict says and that the owner counts read fairly. A page can't be published while its verdict isn't live, or if it cites a source the verdict doesn't list, states an owner count the verdict doesn't, or has a number that isn't in the verdict. To get a new one, run `npm run problems -- <verdict-slug>` on the Mac; products without enough evidence are skipped before any cost.

## Best-for pages (rankings by use)

The product finder (`/finder`) and the "Best <type> for <use>" rankings (`/best/headphones-for-travel`, `/best/air-fryers#air-fryers-for-quiet`) rank products by how well they fit a use, not by their overall score. The uses per product type are a fixed list in `client/src/data/finder.json`. Each use has a `page` (the end of its address) and a `for` phrase ("Best headphones for <for>").

You don't set the order. `npm run best-uses -- --all` has the AI rate every reviewed product for every use from the research in its verdict, with cited reasons and a weak spot. Each product type's ranking appears in the **Best-for pages** tab: open it to see every use in order, with ratings, reasons and sources, then approve or reject it as a whole. A use is shown once 3 products are rated "decent fit" or better: on its own page if the type has `"usePages": true` in `finder.json` (only headphones today), otherwise as a section of `/best/<type>`. Turn separate pages on only when enough products are reviewed for the pages to really differ: Google treats many pages that reorder the same few products as spam. Then remove that type's temporary redirects from `client/vercel.json`.

After you publish a new verdict or update one, run `npm run best-uses -- <type>` for its type and approve the new ranking. Until then the new product isn't in that type's finder results or use pages (`npm run check:verdicts` reminds you).

## Unpublishing

There is no unpublish button yet. To take a verdict down, delete `client/src/data/verdicts/<slug>.json` on `main` and set the draft back to `pending` in the drafts repo. See [OPERATIONS.md](OPERATIONS.md).

## Link report

The weekly link check's results appear in `/admin`. Fix or replace broken sources by editing and re-approving the verdict.
