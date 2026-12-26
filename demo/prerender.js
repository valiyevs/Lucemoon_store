// Writes a ready HTML page for each public address (home, catalog, categories, stores, products),
// plus sitemap.xml and robots.txt, so search engines and link previews see real content and data
// (schema.org JSON-LD) without running the app. In the browser the app takes over the page as usual.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createApp, migrate } from '../src/core/app.js';
import { seed } from '../src/core/seed.js';
import { openDb } from '../src/db/node-sqlite.js';
import { PHOTOS } from '../public/photos.js';
import { PAGES } from '../public/pages.js';
import { SITE } from '../public/site-config.js';

const AZ = { 'ə': 'e', 'ı': 'i', 'ö': 'o', 'ü': 'u', 'ş': 's', 'ç': 'c', 'ğ': 'g', '×': 'x', '²': '2' };
export const slugify = (t) => String(t || '').toLowerCase().replace(/[əıöüşçğ×²]/g, (c) => AZ[c]).normalize('NFKD').replace(/[^\x00-\x7f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const azn = (q) => (q / 100).toFixed(2);
const money = (q) => azn(q) + ' ₼';
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const cut = (s, n = 158) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };

// samples: the goods in this build are samples nobody can order: their pages say so, carry no offer and stay out of search engines.
export async function prerender(out, shell, site, { samples = false, cards = true } = {}) {
  if (!cards) SITE.cards = false;
  site = site.replace(/\/$/, '');
  const db = openDb(); await migrate(db); await seed(db, { hashes: {} });
  const app = createApp({ db, sampleOrders: !samples });
  const get = async (p) => { const [path, qs = ''] = p.split('?'); const r = await app.handle({ method: 'GET', path, query: Object.fromEntries(new URLSearchParams(qs)), body: {}, raw: '', headers: {} }); return r.body; };
  const photo = (p) => (PHOTOS.has(slugify(p.title)) ? `${site}/img/p/${slugify(p.title)}.webp` : `${site}/brand/og.png`);
  const ppath = (p) => `/p/${p.id}-${slugify(p.title)}`;
  const crumbsLd = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + path })) });
  const org = { '@type': 'Organization', '@id': site + '/#org', name: 'Lucemoon', url: site + '/', logo: site + '/brand/apple-touch-icon.png' };
  const card = (p) => `<li><a href="${ppath(p)}">${h(p.title)}</a> · ${h(p.brand_name)} · ${money(p.price_qepik)}</li>`;
  const pages = [];

  const page = (path, { title, desc, body, data, image, type = 'website', hide = false }) => {
    const url = site + (path === '/' ? '/' : path);
    let html = shell
      .replace(/<title>[^<]*<\/title>/, `<title>${h(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${h(desc)}">`)
      .replace('</head>', [
        ...(hide ? ['<meta name="robots" content="noindex">'] : []), `<link rel="canonical" href="${h(url)}">`,
        `<meta property="og:type" content="${type}">`, `<meta property="og:site_name" content="Lucemoon">`, `<meta property="og:locale" content="az_AZ">`,
        `<meta property="og:title" content="${h(title)}">`, `<meta property="og:description" content="${h(desc)}">`, `<meta property="og:url" content="${h(url)}">`,
        `<meta property="og:image" content="${h(image || site + '/brand/og.png')}">`, `<meta name="twitter:card" content="summary_large_image">`,
        ld({ '@context': 'https://schema.org', '@graph': [org, ...data] }), '</head>'].join('\n'))
      .replace(/<main class="wrap" id="view">[\s\S]*?<\/main>/, `<main class="wrap" id="view"><div class="seo">${body}</div></main>`);
    const file = path === '/' ? 'index.html' : path.slice(1) + '.html'; // served without .html (cleanUrls)
    mkdirSync(dirname(join(out, file)), { recursive: true }); writeFileSync(join(out, file), html);
    if (!hide) pages.push(path);
  };

  const home = await get('/catalog/home');
  const cats = home.categories, sellers = home.sellers;
  page('/', {
    title: 'Lucemoon: elektrik malları marketpleysi',
    desc: 'Kabel, avtomat açar, rozetka, LED işıqlandırma, alətlər və günəş enerjisi avadanlığı. Yoxlanmış mağazalar, texniki göstəricilərə görə axtarış, bir səbətdə bir neçə mağaza.',
    data: [{ '@type': 'WebSite', '@id': site + '/#web', name: 'Lucemoon', url: site + '/', inLanguage: 'az', publisher: { '@id': site + '/#org' },
      potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: site + '/s?q={search_term_string}' }, 'query-input': 'required name=search_term_string' } }],
    body: `<h1>Lucemoon: elektrik malları marketpleysi</h1><p>Kabel, avtomat açar, rozetka, işıqlandırma, alətlər və günəş enerjisi bir neçə yoxlanmış mağazadan, bir səbətlə.</p>
<h2>Kateqoriyalar</h2><ul>${cats.map((c) => `<li><a href="/c/${c.slug}">${h(c.name)}</a> (${c.count} məhsul)</li>`).join('')}</ul>
<h2>${samples ? 'Nümunə məhsullar' : 'Günün təklifləri'}</h2><ul>${home.featured.map(card).join('')}</ul>
<h2>${samples ? 'Nümunə mağazalar' : 'Mağazalar'}</h2><ul>${sellers.map((s) => `<li><a href="/store/${s.slug}">${h(s.store_name)}</a></li>`).join('')}</ul>`
  });

  const all = await get('/catalog/products');
  page('/s', {
    title: 'Bütün elektrik malları | Lucemoon',
    desc: samples ? 'Lucemoon kataloqu: kabel, avtomat açar, rozetka, işıqlandırma, alətlər və günəş enerjisi avadanlığı texniki göstəricilərə görə.' : `Lucemoon kataloqu: ${all.total} məhsul, ${cats.length} kateqoriya, ${sellers.length} mağaza. Qiymətlər AZN ilə.`,
    data: [crumbsLd([['Ana səhifə', '/'], ['Kataloq', '/s']])],
    body: `<h1>Bütün məhsullar</h1><ul>${all.items.map(card).join('')}</ul>`
  });

  const itemList = (items) => ({ '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: site + ppath(p), name: p.title })) });
  for (const c of cats) {
    const d = await get('/catalog/products?category=' + c.slug);
    const brands = [...new Set(d.items.map((p) => p.brand_name))];
    page('/c/' + c.slug, {
      title: `${c.name}: qiymətlər və mağazalar | Lucemoon`,
      desc: samples ? cut(`${c.name}: texniki göstəricilərə görə seçim. ${brands.slice(0, 5).join(', ')}.`) : cut(`${c.name}: ${d.total} məhsul${d.total ? ', ' + money(d.price_range[0]) + '-dan' : ''}. ${brands.slice(0, 5).join(', ')}. Texniki göstəricilərə görə seçin, bir neçə mağazadan bir səbətlə alın.`),
      data: [crumbsLd([['Ana səhifə', '/'], ['Kataloq', '/s'], [c.name, '/c/' + c.slug]]), ...(samples ? [] : [itemList(d.items)])],
      body: `<nav><a href="/">Ana səhifə</a> / <a href="/s">Kataloq</a> / ${h(c.name)}</nav><h1>${h(c.name)}</h1><p>${d.total} məhsul. Brendlər: ${h(brands.join(', '))}.</p><ul>${d.items.map(card).join('')}</ul>`
    });
  }

  for (const s of sellers) {
    const d = await get('/catalog/products?seller=' + s.slug), st = d.store;
    page('/store/' + s.slug, { hide: samples,
      title: `${st.store_name}: elektrik malları mağazası | Lucemoon`,
      desc: cut(`${st.store_name} Lucemoon-da: ${st.product_count} məhsul. ${st.description || ''} ${st.return_policy || ''}`),
      data: [crumbsLd([['Ana səhifə', '/'], [st.store_name, '/store/' + s.slug]]),
        { '@type': 'Store', '@id': site + '/store/' + s.slug + '#store', name: st.store_name, url: site + '/store/' + s.slug, description: st.description || undefined }, // no aggregateRating until buyers can really review a store
        itemList(d.items)],
      body: `<nav><a href="/">Ana səhifə</a> / ${h(st.store_name)}</nav><h1>${h(st.store_name)}</h1><p>${h(st.description || '')}</p><p>${h(st.return_policy || '')}</p><ul>${d.items.map(card).join('')}</ul>`
    });
  }

  for (const it of all.items) {
    const { product: p, specs, seller } = await get('/catalog/products/' + it.id);
    const specText = specs.map((x) => `${x.label}: ${x.value}${x.unit ? ' ' + x.unit : ''}`);
    page(ppath(p), { hide: samples,
      type: 'product', image: photo(p),
      title: `${p.title}: ${money(p.price_qepik)} | Lucemoon`,
      desc: cut(`${p.title}, ${p.brand_name}. ${samples ? 'Nümunə məhsul.' : `${money(p.price_qepik)}, ${p.stock > 0 ? 'stokda var' : 'stokda yoxdur'}.`} ${p.description}`),
      data: [crumbsLd([['Ana səhifə', '/'], [p.category_name, '/c/' + p.category_slug], [p.title, ppath(p)]]), {
        '@type': 'Product', '@id': site + ppath(p) + '#product', name: p.title, description: p.description, image: photo(p), sku: p.sku, mpn: p.part_number || undefined, gtin13: p.ean || undefined,
        category: p.category_name, brand: { '@type': 'Brand', name: p.brand_name }, countryOfOrigin: p.country || undefined,
        additionalProperty: specs.map((x) => ({ '@type': 'PropertyValue', name: x.label, value: String(x.value), unitText: x.unit || undefined })),
        offers: samples ? undefined : { '@type': 'Offer', url: site + ppath(p), priceCurrency: 'AZN', price: azn(p.price_qepik), itemCondition: 'https://schema.org/NewCondition',
          availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          seller: { '@type': 'Organization', name: seller.store_name, url: site + '/store/' + seller.slug },
          shippingDetails: { '@type': 'OfferShippingDetails', shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'AZ' },
            shippingRate: { '@type': 'MonetaryAmount', currency: 'AZN', value: azn(p.price_qepik >= (seller.free_delivery_from_qepik || Infinity) ? 0 : seller.delivery_fee_qepik || 0) } } }
      }],
      body: `<nav><a href="/">Ana səhifə</a> / <a href="/c/${p.category_slug}">${h(p.category_name)}</a> / ${h(p.brand_name)}</nav>
<h1>${h(p.title)}</h1>${samples ? '<p>Bu məhsul nümunədir, sifariş verilmir.</p>' : ''}<p><b>${money(p.price_qepik)}</b>${p.compare_at_qepik ? ` <s>${money(p.compare_at_qepik)}</s>` : ''} · ${p.stock > 0 ? 'Stokda var' : 'Stokda yoxdur'} · Satıcı: <a href="/store/${seller.slug}">${h(seller.store_name)}</a></p>
<p>${h(p.description)}</p><h2>Texniki göstəricilər</h2><ul>${specText.map((t) => `<li>${h(t)}</li>`).join('')}<li>Brend: ${h(p.brand_name)}</li>${p.part_number ? `<li>Part nömrəsi: ${h(p.part_number)}</li>` : ''}${p.ean ? `<li>EAN: ${h(p.ean)}</li>` : ''}</ul>`
    });
  }

  for (const [k, pg] of Object.entries(PAGES)) page('/' + k, {
    title: pg.title + ' | Lucemoon', desc: pg.desc, data: [crumbsLd([['Ana səhifə', '/'], [pg.title, '/' + k]])],
    body: `<nav><a href="/">Ana səhifə</a> / ${h(pg.title)}</nav><h1>${h(pg.title)}</h1>${pg.body()}`
  });

  page('/sell', {
    title: 'Mağazanı Lucemoon-da aç: 4–12% komissiya | Lucemoon',
    desc: 'Elektrik malları satırsınız? Lucemoon-da mağaza açın: kateqoriyaya görə 4–12% komissiya yalnız satışdan, ayrıca satıcı kabineti, sifariş və ödəniş uçotu.',
    data: [crumbsLd([['Ana səhifə', '/'], ['Mağaza aç', '/sell']])],
    body: `<nav><a href="/">Ana səhifə</a> / Mağaza aç</nav><h1>Mağazanı Lucemoon-da aç</h1><p>Müraciətdən sonra admin sənədləri yoxlayır. Təsdiqdən sonra məhsul yerləşdirib sifariş qəbul edə bilərsiniz.</p><ul><li>Kateqoriyaya görə 4–12% komissiya, yalnız satışdan tutulur, hər məhsul sətri üçün ən azı 0.10 ₼</li><li>Pul çatdırılmadan 14 gün sonra açılır, çərşənbə axşamı və cümə günləri köçürülür</li><li>Ayrıca satıcı kabineti: məhsullar, sifarişlər, maliyyə, işçilər</li></ul>`
  });

  const today = new Date().toISOString().slice(0, 10);
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) =>
    `  <url><loc>${h(site + p)}</loc><lastmod>${today}</lastmod><priority>${p === '/' ? '1.0' : p.startsWith('/p/') ? '0.8' : '0.6'}</priority></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(out, 'robots.txt'), ['User-agent: *', 'Allow: /',
    ...['/cart', '/checkout', '/pay', '/login', '/register', '/account', '/order/', '/track', '/seller', '/admin'].map((p) => 'Disallow: ' + p),
    '', 'Sitemap: ' + site + '/sitemap.xml', ''].join('\n'));
  return pages.length;
}
