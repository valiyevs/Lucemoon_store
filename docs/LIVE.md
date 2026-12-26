# Moving the live site to the shared database

Prepared on branch `server-db`; nothing here is switched on. Until the move the live site (`main`) is the browser-only demo:
no order and no store application reaches anyone. Every step that touches the live site waits for the owner's own yes.

## What visitors get after the move
- Real accounts, store applications, orders and letters, in their own tables (`lucemoon_live`), apart from the test address.
- The sample stores stay, marked "Nümunə" and after the real ones. Nobody can order from them, their pages stay out of search
  engines, their accounts are locked, and the role switch is gone (owner's choice, 26 Dec 2026).
- Cash on delivery only, until Epoint is connected (`cards: false` in `LIVE`).
- One real administrator.

## Needed from the owner first
1. Company name, tax ID, address, e-mail, phone and hours for the information pages (`public/site-config.js`), and the offer and
   privacy pages read by a lawyer. Without them no real orders should be taken.
2. The paid plans, or a clear no: Supabase (own daily backups, the project never sleeps) and Vercel (its free plan is not for business use).
3. Two secrets typed into the Supabase dashboard (Edge Functions, Secrets): `LIVE_ADMIN_EMAIL` and `LIVE_ADMIN_PASSWORD`, 12 characters or
   more, never in chat. They only make the first administrator and can be deleted after the first sign-in.
4. The yes to the move.

## Steps, about in this order
1. Tables: `node tools/pg-schema.mjs lucemoon_live` prints them; apply as a migration (the owner approves it in Supabase).
2. `ENVIRONMENTS` in `supabase/functions/api/config.js` gets `production: LIVE`; tests; deploy the function. The daily copy then follows
   the live tables by itself.
3. Merge `server-db` into `main` and push: Vercel builds the server version. In the production build cards are off by the same setting.
4. Look at the live site: home, a sample product, sign-up, a store application, sign-in of the administrator, a letter. The first call
   fills the empty tables with the categories and the sample stores.
5. The seller-terms document still says payouts after 7 days; change it to 14.

Going back: revert the merge on `main`. The demo returns at once and the live tables stay as they are.

## Later
- Epoint: a provider class in `src/core/payment.js`, `cards` on.
- Products and stores added after a build are open to search engines through `open.html`, but they are not in `sitemap.xml` yet.
- When there are enough real stores: suspend the sample stores in the admin cabinet; they leave the catalogue, old records stay.
