# Lucemoon design system

Chosen with the ui-ux-pro-max skill (nextlevelbuilder/ui-ux-pro-max-skill), searches for
"multi-vendor marketplace electrical goods", e-commerce colour, typography, bento and UX rules.

## Direction
- Product type: marketplace. Style: vibrant, block-based flat design with bento category grid and light micro-interactions.
- Brand: Lucemoon (luce = light, moon). Logo: crescent moon in a violet square, wordmark "Luce" + bold "moon".

## Colour tokens (style.css :root, light and dark via light-dark())
| Token | Light | Use |
|---|---|---|
| --brand | #6d28d9 | trust violet: links, active nav, focus, primary buttons |
| --buy | #15803d | transaction green: add to cart, checkout, pay, approve |
| --acc | #c2410c | sale orange: discount badges, sale prices, cart badge |
| --night | #24104f | hero, highlighted KPI, promo tile |
| --moon | #ffc83d | moon gold: hero call to action, logo accent |
| ok / warn / bad | green / amber / red | status pills and banners |

Skill palette was #7C3AED / #16A34A / #EA580C; each is darkened one step so white text meets 4.5:1 contrast.

## Type
- Type: Onest (variable 100–900) for headings and text, 16px base (no iOS zoom on inputs). Chosen because it has every Azerbaijani letter (Ə ə Ğ ğ İ ı Ş ş Ç ç Ö ö Ü ü), the manat sign and Cyrillic in one family; the earlier Rubik had no ə, so ə fell back to another font.

## Layout rules
- Mobile first, checked logically at 375px: bottom tab bar (4 items: Ana səhifə, Kataloq, Səbət, Kabinet) under 900px; top nav labels from 1100px.
- Category chip bar under the header; filters open as a bottom sheet on phones, sticky sidebar from 960px.
- Product card: square thumb, brand, two-line title, stock dot, price, green 44px add button; discount badge top left.
- Product page: sticky buy bar above the tab bar on phones.
- Seller and admin cabinets: side menu (horizontal pills on phones, vertical card on desktop), KPI tiles, order cards with progress steps, tables become label/value cards under 600px.
- Touch targets at least 44px, visible focus ring, reduced-motion respected, skeleton while loading, empty states with an icon, one line and an action.
- No emoji as icons: one line-icon family drawn inline (app.js ICONS).

## Redesign v3 (Dec 16, 2026): quality rounds to 98/100
Scored each round against: visual hierarchy, typography, spacing, colour, imagery and product cards, mobile layout, navigation, empty/loading states, accessibility, polish. Checked in headless Chromium at 390x844 and 1366x900.
- Round 0 (old v2): 46. Round 1 (style rewrite, new home): ~80. Round 2 (mobile hero, product page, footer): ~86. Round 3 (cabinet menus, cart, moderation, store page): ~93. Round 4 (contrast, formats, details): 98.
- Self-hosted Onest (OFL): latin, latin-ext, cyrillic, cyrillic-ext subsets. Light theme only.
- Fixed: global `min-width:0` made scroll pills collapse (now `flex:none`); prices never wrap (`&nbsp;₼`, thin grouping); dates as "16 dek, 23:14" (Asia/Baku) instead of locale "M12 16"; search box clears off /s.
- Cart: remove button in line corner, pickup as a selectable option card, summary with items/delivery/total. Checkout summary clamps titles.
- Store page has a hero with rating, product count, delivery, pickup and returns. Admin seller details as a key/value list; moderation card with status, specs, seller text and empty state.
- Contrast: all text pairs >= 4.5:1 (ok green darkened to #146c34). Focus rings on all controls, reduced-motion respected.

## v4 (Dec 16): photoreal product renders and motion

- Product photos: photo sites are unreachable from the build environment, so every catalogue product has a studio render made with three.js (PBR materials, ACES tone mapping, room environment light, soft contact shadow). Sources in `tools/renders/` (models.js = one parametric model per product kind; mkjobs.py maps titles to models; drive.mjs renders in headless Chromium; post.py crops and writes `public/img/p/<slug>.webp`, 480 px, transparent). `public/photos.js` lists which slugs have a photo; `thumb()` falls back to the SVG illustration. Seller uploads (`p.image`) always win.
- frontend-design skill pass: kickers and table headers are sentence case (no all-caps), arrow glyphs removed from links and buttons, middle-dot meta strings replaced with commas or brackets.
- Motion, following "one orchestrated moment plus motion that answers the user": home hero entrance (text rises, products drop onto a moonlit stage, the bulb lights up, stats count up), pointer parallax on the hero (fine pointers only), add to cart flies the product image into the cart and bumps the badge, View Transitions between pages with the product image morphing from card to gallery, hover zoom on the product gallery. All of it is off under prefers-reduced-motion.

## v5 (Dec 16): Azerbaijani type, 360° viewer, friendlier cards

- Fonts: switched to Onest (see Type above). Verified glyph coverage with fontTools and in Chromium at weights 400 to 800.
- 360° product viewer: product page has a "Şəkil / 360° baxış" switch. 360° lazy-loads `public/3d/` (three.js r170, MIT, plus the same parametric models that made the photos, `jobs.js` maps product slug to model settings). Drag or swipe to orbit, wheel or pinch to zoom, buttons for zoom, spin on/off, reset and full screen, Esc leaves full screen. Spins by itself until touched, stops spinning under reduced motion, renders only while moving, frees the WebGL context when the page changes. View transitions are skipped while a viewer is open (a live canvas can stall the snapshot). Products with a seller photo or without WebGL keep the photo only.
- Product cards: shadow instead of border, seller under the title, price with old price on one line, stock line, full-width labelled "Səbətə at" button (easier to hit than an icon), "360°" chip on products that have the viewer.

## v6: photo-led storefront (Dec 17)
- Home: hero carousel of three real photos (scroll-snap, dots, auto-advance that stops on hover/touch and never runs with reduced motion), two photo promo tiles, trust bar, category photo tiles, wide and half photo banners.
- Category pages open with a photo header; the seller landing (/sell) has a photo hero.
- Photos are free-licence Unsplash images listed in tools/scenes.json (primary and backup id each). `demo/build.js` downloads them at build time into dist/scenes (1600w and 720w WebP) and writes dist/scenes.js. If a download fails the slot falls back to a product render, so the page never shows a hole.

## v7 (17 Dec 2026): Google Stitch design system

Rebuilt to match Shahin's Stitch screens (home, catalog with filters, product, cart and checkout, seller cabinet) and `lucemoon_design_system.md`.

- Colours: background #F7F9FB, navy #0F2147 (primary, text on amber), amber #F59E0B (buy actions, hover #D97706), blue #1E5BBA (links, sellers), success #117A37, lines #E1E2EC.
- Type: Onest for headings, Inter for UI text, Red Hat Mono for SKUs and order numbers. All self-hosted with Azerbaijani letters (ə ğ ı ö ş ü ç).
- Shape: 16 px cards, 12 px buttons and inputs, pill chips; one soft navy shadow.
- Logo: "Ay lampa" (bulb with amber crescent) from `/brand`, copied to `public/brand/`; favicon and apple-touch icon from the same set. Cabinet sidebar uses the dark logo.
- Home: navy hero with room photo, four trust cards, category tiles, deal grid, solar and tools panels, verified sellers.
- Catalog: filter column on desktop, bottom sheet on mobile with chips, checkbox lists and a "N məhsulu göstər" button.
- Product: gallery with photo / 360° switch and thumbnails, spec pills, price box, quantity, seller offer, specs table.
- Cart and checkout: grouped by seller, numbered checkout steps, sticky order summary.
- Seller cabinet: navy sidebar, four KPI cards, recent orders table, low stock, best sellers, quick price and stock edit.
- Mobile: five-item tab bar and floating cart pill.


## Languages (v8)
- Azerbaijani is the source language. RU and EN come from `public/i18n.js` (engine) and `public/i18n-dict.js` (dictionary).
- The engine translates the rendered page: every text node and placeholder / aria-label / title / alt passes through `tr()`.
  It keeps the original text, so switching languages needs no reload; the choice is saved in localStorage `em_lang`.
- Lookup order: exact entry, entry with numbers as `{n}` (plurals `{0|товар|товара|товаров}`), rules (dates, "X: value"),
  comma-separated parts, then catalogue PHRASES (product types, colours, units, cable grades, addresses).
- Store names, brands, models, SKUs and part numbers are not translated. Russian uses ВВГнг / ШВВП / АВВГ and мм², Вт, кВт, м.
- To add text: add the Azerbaijani string as a key in `i18n-dict.js` with `['русский', 'English']`.

## Cabinets (v9)
- Buyer, seller and admin cabinets are separate: own address, own sign-in page, own session (`sessions.portal`). The server accepts a cabinet's routes only with that cabinet's session and answers 401 with the cabinet name, so the client opens the right sign-in.
- All three cabinets share one shell: navy sidebar (desktop) or a scrolling tab row (phone), with Parol and Çıxış at the end.
- Sign-in pages: one card per cabinet, coloured top edge (buyer blue, seller amber, admin navy), show/hide password button.

## Finish (26 Dec 2026)
- `public/finish.css` loads after `style.css` and polishes the current design; colours, layout order and product pictures stay the same. Removing its link in `index.html` brings the earlier look back, apart from the small template changes below.
- The site's own photos (`tools/scenes.json`) now also open each category page, stand behind the two home panels and beside the buyer and seller sign-in.
- Product page: price, quantity and "Səbətə at" sit in one card (`.buy8`); the seller block no longer repeats the price.
- Cabinets on phones: order and product rows are compact two-line rows instead of squeezed tables; the category list in admin is visible again.
- Purple left over from an early version is gone; borders of inputs are stronger.
