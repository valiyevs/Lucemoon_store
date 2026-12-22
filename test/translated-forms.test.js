// The page text is translated in place. A dropdown option without its own value would send the translated word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('every dropdown option carries its own value', () => {
  const lists = app.replace(/<datalist[\s\S]*?<\/datalist>/g, ''); // brand suggestions: names are not translated
  const bare = [...lists.matchAll(/<option\b[^`]{0,120}/g)].map((m) => m[0]).filter((t) => !/^<option value=/.test(t));
  assert.deepEqual(bare, []);
});

test('form errors are translated whole, in both languages', async () => {
  const { setLang, tr } = await import('../public/i18n.js');
  globalThis.document ??= { documentElement: {}, querySelectorAll: () => [], body: null };
  for (const l of ['ru', 'en']) {
    try { setLang(l); } catch { /* there is no page to redraw here */ }
    for (const t of ['Telefon: bu xana düzgün doldurulmayıb', 'Ünvan: bu xana mütləqdir', 'Keçirici: bu xana mütləqdir', 'SKU: bu SKU artıq var', 'Fayl: yalnız PDF, JPG və ya PNG faylı yükləyin', 'Texniki göstərici: bu xana mütləqdir'])
      assert.doesNotMatch(tr(t), /[əğışç]|xana|faylı/, `${l}: ${tr(t)}`);
  }
});

test('table labels shown on a phone have a translation', async () => {
  const { setLang, tr } = await import('../public/i18n.js');
  for (const l of ['ru', 'en']) {
    try { setLang(l); } catch { /* no page */ }
    const same = [...new Set([...app.matchAll(/data-l="([^"$]+)"/g)].map((m) => m[1]))].filter((t) => /[əğışçöü]/i.test(tr(t)) && tr(t) === t);
    assert.deepEqual(same, [], l);
  }
});
