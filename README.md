# Lucemoon: electrical goods marketplace (MVP)

Multi-vendor marketplace for electrical goods: every seller has its own cabinet (products with electrical specs, stock, orders, finance, staff), buyers shop by technical filters, the platform takes a commission and pays sellers out.

Brand name Lucemoon (chosen by the owner). Sample data only. Design tokens and rules: `docs/DESIGN.md`. Built from the prompt and plan in the Claude Doc "Elektrik malları platforması".

## Run it (Node.js 22.5 or newer, no packages needed)

```bash
npm start          # http://localhost:3000, creates ./data/marketplace.db with sample data
npm test           # 9 tests: money, order statuses, ledger, tenant isolation, payouts
npm run reset      # start again from fresh sample data
```

Sample accounts (password `demo1234`): `admin@demo.az`, `satici1@demo.az` … `satici5@demo.az` (satici5 is waiting for approval), `alici@demo.az`.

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
