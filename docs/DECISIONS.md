# Decisions and assumptions

## Stack for this MVP

The plan names Next.js, NestJS, PostgreSQL (Prisma), Meilisearch and Redis for production. This MVP was built in a sandbox with no hosting, so it uses:

- Node.js 22 with no runtime packages: `node:http` and the built-in `node:sqlite`.
- One core (`src/core`) that only talks to a small database adapter (`all`, `get`, `run`, `exec`) and Web Crypto. The same code runs on the server and in the browser demo (sql.js).
- A plain JavaScript single page app, no build step.

Moving to the planned stack later: the schema maps one to one to Postgres tables, the routes map to NestJS controllers, and `search.js` is the place to swap in Meilisearch. Business rules (status machine, commission, ledger) are plain functions and can be moved as they are.

## Assumed, not yet confirmed

- Market: Azerbaijan, currency AZN, prices include 18% VAT.
- Interface language: Azerbaijani only for now. Russian and English are planned, not done.
- Commission: 10% default, 8% cables, 6% solar. Seller money is held 14 days after delivery (7 until 26 Dec 2026), then can be paid out.
- Delivery: each seller sets its own fee and free-delivery threshold, and can offer pickup. No courier integration yet.
- Payment: card through a payment provider's hosted page (mock here), or cash on delivery. For cash orders the seller owes the commission, which is taken from its balance.

## How money works

- All amounts are whole qəpik (integers). Percentages are basis points.
- Every money movement is a double-entry ledger transaction that sums to zero (`ledger_entries`). `GET /api/admin/ledger/check` lists any transaction that does not.
- One buyer order is split into one sub-order per seller. Commission is fixed on each order line when the order is placed.
- Rejecting or cancelling a paid sub-order refunds through the provider and returns stock.
- Webhooks are verified by HMAC and processed once (`webhook_events`).

- A card order that is not paid within 60 minutes (`settings.payment_minutes`) is cancelled and its stock returned. If the money arrives later, it is recorded and refunded.
- A buyer can cancel until the seller accepts (unpaid, new or paid); after that only the platform can.
- A store's free-delivery threshold of 0 means "no threshold".

## Security in this MVP

- Payments are addressed by the provider's random reference, never by a running number.
- The buyer's phone never goes into an address; the order page keeps it in the tab.

- Passwords: PBKDF2-SHA256, 120 000 rounds. Login rate limit: 10 tries per 10 minutes.
- Session in an HttpOnly, SameSite=Lax cookie; non-GET requests need a custom header (CSRF).
- Every seller query takes the seller id from the logged-in membership, never from the request. A test checks this.
- Seller staff roles: owner, manager, warehouse, accountant.
- Admin actions go to `audit_log`.

## Left out of the MVP

- SMS codes, two-factor login, password reset by email.
- Document upload for seller checks (VÖEN certificate and others).
- Reviews and ratings by buyers, returns flow, disputes.
- Courier integrations, invoices and e-qaimə, accounting export beyond the payout CSV.
- Real search engine, image storage service (images are stored resized in the database).

## Before production

1. Pick the payment provider and get a test account, then write a provider class next to `MockPaymentProvider`.
2. Move to PostgreSQL, add backups.
3. Hosting, domain, HTTPS (set `NODE_ENV=production` for secure cookies).
4. Legal pages: offer for buyers, contract for sellers, privacy policy (with a lawyer).
5. The items under "Left out" that are needed for launch.

## Shared database (22 Dec 2026, branch `server-db`)
- One core, two databases. `src/core` awaits every database call; `src/db/node-sqlite.js` (tests, local server), `src/db/sqljs.js` (browser demo) and `src/db/postgres.js` (shared database) are interchangeable. The whole test suite runs on both: `npm test`, and `TEST_PG_URL=postgres://... npm test` after `npm i postgres`.
- PostgreSQL is a Supabase project in Frankfurt. The tables are in their own schema `lucemoon`, which the public data API does not serve, with row level security and no policies. `npm run schema:pg` writes the migration from `src/core/schema.js`.
- The API is one Supabase Edge Function (`supabase/functions/api`). Its database connection is built in, so no database password is stored in this repository or on Vercel.
- The browser talks to `/api` on the site itself. `api/proxy.js` passes the request on with the identity token Vercel signs for this project; the API checks the signature, project and environment and refuses everyone else.
- Only the `preview` environment may call it for now: sample stores, role switch, test card payment. `production` is added in `supabase/functions/api/config.js` when the owner decides to open the shop.
- Two requests at the same moment: actions on an order or a payout take a named lock, stock rows change in product order, sign-in attempts are counted in the database.
- Product photos of sellers are sent by address (`/api/images/:id`), not inside every list.
- Pages and late answers: with a real server an answer can arrive after the visitor has moved on. `api()` drops a read that belongs to a page already left, and the loading skeleton is drawn only where nothing is drawn yet. Reads not tied to a page pass `keep`.
- Forgotten password: `POST /auth/forgot` always answers the same; the link (one use, one hour, three an hour) carries its code after `#`, only a hash of the code is stored, and using it signs the account out everywhere. No link for the admin cabinet.
- Letters go through the `emails` table. They are sent through Brevo (`supabase/functions/api/mailer.js`) once `BREVO_API_KEY` is in the function's secrets, from the account's verified sender named Lucemoon and no other; until then letters are `kept` and never sent later. Sample accounts (@demo.az) never get mail. `previewLetters` lets the admin read letters and must stay off anywhere real people have accounts, because a reset letter opens the account.
- Letters to a store carry no buyer name, phone or address. Sample accounts (`@demo.az`) never get mail.
- Open pages ask `/me` once a minute for a new notice; browser notifications only after the visitor turns them on.
- Stores' papers: PDF, JPG or PNG up to 3 MB, content checked against its type, in the private Storage bucket `seller-documents` (no access rules, only the function's key). Opened by the store's owner and manager and the admin; each opening by the admin is in the audit log. Approval needs the VÖEN certificate; after approval papers can't be deleted.
- Limits (`supabase/functions/api/limits.js`), per internet address (an IPv6 /64 counts as one): 600 requests a minute, counted in memory before the database is touched; in ten minutes 20 new accounts, 15 forgotten-password requests, 30 orders, 60 sign-ins or order look-ups, 60 large uploads and 300 other changes, counted in the database. Per account, sign-in attempts are limited in the core. They are generous because mobile operators put many people behind one address. A held request gets 429 with `Retry-After`.
- Daily copy (`supabase/functions/api/backup.js`), about 02:05 Baku time, second try at 03:05. pg_cron calls `lucemoon_ops.request('backup')`, which sends a one-time ticket to the function, so no key is stored for it. The copy is one compressed file in the private bucket `backups` (14 kept), read back and compared before it counts; new stores' papers are copied too. Sessions, reset links and the text of letters are left out. A copy that fails, or a timer that stops, puts a notice in the admin's list.
- Getting data back: `SELECT lucemoon_ops.request('restore', 'db/<file>')` puts the copy (path from `lucemoon_ops.backups`) into the separate schema `lucemoon_restore`; check it, move the needed rows back by hand, then drop that schema. Nothing overwrites the working tables by itself.
- The copy sits in the same Supabase project, so it helps against mistakes, not against losing the project. Before real sales: the paid plan with its own daily backups. That plan does not copy stored files, so the papers' copy stays useful.
- Products from a table (`public/xlsx.js`, `public/bulk.js`, `POST /seller/products/import`): one template for each category, because technical fields differ. The file is read on the seller's device and only its rows are sent, 100 a call, 1000 a file. First a check that saves nothing, then the good rows; wrong rows are listed with the column and never saved. A SKU the store has gets only its price and stock changed, so it does not go back to moderation; sending the same file again changes nothing. No pictures in the table: they are added on the product's page.
- The night's copy is skipped only when another one was made in the last 3 hours (the second timer). Until 24 December it was 20 hours, so a copy made by hand in the day cancelled the night's: the night of 23 to 24 December has none.
- Returns after delivery (`src/core/returns.js`, `public/returns.js`): the buyer asks within `return_days` (setting, 14) of delivery; the store accepts or declines with a reason; money moves only when the store (or the platform, after a dispute) confirms, once, under the order's lock. The buyer can turn to the platform when declined (7 days) or when the store is silent for 3 days. Card: the refund comes from the store's balance and the platform gives back its commission on those goods. Cash: the store returns the cash itself and gets the commission back. The delivery fee goes back only for the store's fault and when all goods of that store's part return.
- Store payout waits 14 days after delivery (`hold_days`), the same as the return window (`return_days`), so a return is normally asked while the money is still held; money asked back stays held until the return is closed. The owner chose this on 26 Dec 2026, for the test address first. A shorter `hold_days` set by the admin still works: a return asked after the payout is then taken from the store's next sales. Sales delivered before the change keep their old date.
- Reviews (`src/core/reviews.js`, `public/reviews.js`): a review belongs to a line of a delivered order, so only a buyer who received the goods can write one; one per product for a signed-in buyer. Guests prove the order with its phone. The store's own people and phone numbers are refused. The store answers or complains but cannot remove; the platform hides with a reason the buyer sees. Links are refused. The name is shown as "Rəşad M.".
- Ratings are counted from visible reviews at every read; nothing is stored. The invented store ratings of the sample data are gone (`sellers.rating` is an unused old column). No reviews, no stars.
- What this does not stop: a store can order from itself with another phone and mark it delivered. The platform can hide such reviews; real card payments will make it cost money.
- No photos in a return request yet, and turnover figures stay gross (commission figures are net of returns).
- Seller terms chosen by the owner on 19 Dec 2026 (`src/core/terms.js`), on the test address from 26 Dec: a line that pays commission pays at least 0.10 (never more than the line); the first 20 stores pay 0% for 90 days, then one point less for 12 months and carry the "Təsisçi satıcı" label; a payout is at least 20.00 and is made on Tuesday or Friday (Baku), on another day only when the admin confirms it; a new store starts with free delivery from 150. A place is given at the store's first approval and the 90 days start then; the owner's document names no start, so this is our choice. Sample stores take no place. A rate set by hand for one store beats the later discount but not the 0%. The rate is fixed when the order is placed.
- Not built from that document: the 3-day wait for trusted stores (it conflicts with the later choice of 14 days for payouts and returns), the partner courier with the store's share of free delivery, instalment fees and the 5 business days for a negative balance. They need a courier contract, the payment provider and a lawyer or accountant.
- Sample stores stay when the live site moves (owner's choice, 26 Dec 2026), as samples. A store is a sample when its owner's account ends in `@demo.az`, so no extra column is needed; nobody can register such an address or enter with a Google account of that name. With `sampleOrders: false` their goods are marked, come after the real ones and are refused in the cart and at the checkout, except for a sample account, which is how the order flow is still tried on the test address. The browser demo on the live site keeps its open sample orders until the move.
- Each environment has its own settings and may have its own tables (`supabase/functions/api/config.js`). The live settings are written and tested but not switched on; the steps are in `docs/LIVE.md`.
