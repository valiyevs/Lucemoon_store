# Lucemoon: electrical goods marketplace (MVP)

Multi-vendor marketplace for electrical goods: every seller has its own cabinet (products with electrical specs, stock, orders, finance, staff), buyers shop by technical filters, the platform takes a commission and pays sellers out.

Brand name Lucemoon (chosen by the owner). Sample data only. Design tokens and rules: `docs/DESIGN.md`. Built from the prompt and plan in the Claude Doc "Elektrik malları platforması".

## Run it (Node.js 22.5 or newer, no packages needed)

```bash
npm start          # http://localhost:3000, creates ./data/marketplace.db with sample data
npm test           # 26 tests: money, order statuses, ledger, tenant isolation, payouts, payments, staff roles, search
npm run reset      # start again from fresh sample data
```

### Separate cabinets and passwords
Three cabinets, each with its own address and sign-in; an account opens only its own cabinet (checked on the server):

| Cabinet | Address | Accounts |
|---|---|---|
| Buyer | `/#/login`, then `/#/account` | buyers (self-registration at `/#/register`) |
| Seller | `/#/seller/login`, then `/#/seller` | store owners (`/#/sell` registers account + store) and their staff |
| Admin | `/#/admin/login`, then `/#/admin` | platform admins only (not linked from the public site) |

Every sample account has its own password, set as an environment variable (Vercel: Project → Settings → Environment Variables, then redeploy).
Only PBKDF2 hashes reach the site; an account whose variable is missing cannot sign in.

| Variable | Account |
|---|---|
| `LM_PASS_ADMIN` | `admin@demo.az` |
| `LM_PASS_SATICI1` … `LM_PASS_SATICI5` | `satici1@demo.az` … `satici5@demo.az` (satici5 waits for approval) |
| `LM_PASS_ALICI` | `alici@demo.az` |

Passwords can then be changed in each cabinet (Parol). Store owners add staff in İşçilər: each gets its own account and a one-time password that must be changed at first sign-in.
In the browser demo each visitor's data lives in their own browser, so a password changed there applies to that browser only; the Node server (`npm start`) keeps one shared database.

With `NODE_ENV=production` the server refuses to start while only the test payment provider is installed (`LM_ALLOW_TEST_PAYMENTS=1` allows it for a closed test).

## Browser demo (no server)

```bash
npm install        # only the dev dependency sql.js
npm run build:demo # writes demo/dist, open it from any static host
```

The demo runs the same `src/core` code in the browser on SQLite compiled to WebAssembly, and keeps its data in the browser.

### Vercel

`vercel.json` builds this demo on Vercel: import the repository in Vercel (Add New, Project), keep the defaults and press Deploy. Vercel runs `npm install` and `npm run build:demo` and serves `demo/dist`. No database or environment variables are needed, because every visitor gets their own copy of the sample data in their browser. A shared database (for example Supabase Postgres) is the next step and needs the server code moved off SQLite.

## Layout

| Path | What |
|---|---|
| `src/core/app.js` | All API routes, rules and the order/payment/ledger flow |
| `src/core/schema.js` | Database schema (see `docs/SCHEMA.md`) |
| `src/core/status.js` | Seller order status machine, who may move it |
| `src/core/commission.js` | Commission: seller rule, then category, then default |
| `src/core/payment.js` | Mock payment provider behind a small interface |
| `src/core/search.js` | Search with Azerbaijani, Russian and English words, typo tolerance |
| `src/core/seed.js` | Sample categories, specs, brands, sellers, products, orders |
| `public/` | Storefront, seller cabinet and admin panel (one page app, no build step) |
| `server.js` | Plain Node HTTP server, cookies, CSRF check, security headers |
| `demo/` | Browser demo build |
| `docs/DECISIONS.md` | What was decided, assumed and left out |

## Before going live

See "Before production" in `docs/DECISIONS.md`: real payment provider, Postgres, hosting, legal pages, SMS/2FA, document upload for sellers.
