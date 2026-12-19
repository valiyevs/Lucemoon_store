// Visitor statistics: Google Analytics 4 and/or Yandex Metrica, switched on by the IDs in site-config.js.
// With no ID set nothing loads and nothing is sent.
import { SITE } from './site-config.js';
const GA = SITE.ga4, YM = Number(SITE.metrica) || 0;
const load = (src) => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.append(s); };
if (GA) {
  window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date()); window.gtag('config', GA, { send_page_view: false }); // the app reports each page itself
  load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA));
}
if (YM) {
  window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); }; window.ym.l = Date.now();
  load('https://mc.yandex.ru/metrika/tag.js');
  window.ym(YM, 'init', { defer: true, clickmap: true, trackLinks: true, accurateTrackBounce: true });
}
let last = '';
export function pageview() {
  if (!GA && !YM) return;
  const url = location.pathname + location.search; if (url === last) return;
  const referer = last ? location.origin + last : document.referrer; last = url;
  if (GA) window.gtag('event', 'page_view', { page_location: location.href, page_title: document.title });
  if (YM) window.ym(YM, 'hit', location.href, { title: document.title, referer });
}
// shop events: add_to_cart, begin_checkout, purchase
export function track(name, params = {}) {
  if (GA) window.gtag('event', name, params);
  if (YM) window.ym(YM, 'reachGoal', name, params);
}
