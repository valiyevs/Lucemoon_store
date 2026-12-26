// Sample data for the MVP. Brands are real manufacturers so the catalogue looks familiar;
// sellers, prices, stock and orders are invented sample data.
import { hashPassword } from './crypto.js';

const CATS = [
  ['kabel', 'Kabel və naqillər', 'cable', [
    ['section', 'En kəsiyi', 'enum', 'mm²', ['1.5', '2.5', '4', '6', '10', '16'], 1, 1],
    ['cores', 'Damar sayı', 'number', null, null, 1, 1],
    ['material', 'Keçirici', 'enum', null, ['Mis', 'Alüminium'], 1, 1],
    ['cable_type', 'Marka', 'enum', null, ['VVG-ng', 'NYM', 'PVS', 'ShVVP'], 1, 0],
    ['length', 'Uzunluq', 'number', 'm', null, 1, 0]]],
  ['avtomat', 'Avtomatlar və paylayıcı qutular', 'breaker', [
    ['device', 'Növ', 'enum', null, ['Avtomat açar', 'Diferensial avtomat', 'UZO', 'Paylayıcı qutu'], 1, 1],
    ['current', 'Nominal cərəyan', 'number', 'A', null, 1, 0],
    ['poles', 'Qütb sayı', 'number', null, null, 1, 0],
    ['kA', 'Açma qabiliyyəti', 'number', 'kA', null, 1, 0],
    ['curve', 'Xarakteristika', 'enum', null, ['B', 'C', 'D'], 1, 0],
    ['modules', 'Modul sayı', 'number', null, null, 1, 0]]],
  ['rozetka', 'Rozetka və açarlar', 'socket', [
    ['item', 'Növ', 'enum', null, ['Rozetka', 'Açar', 'Uzadıcı'], 1, 1],
    ['current', 'Cərəyan', 'number', 'A', null, 1, 0],
    ['ip', 'Qoruma dərəcəsi', 'enum', null, ['IP20', 'IP44', 'IP54'], 1, 0],
    ['ground', 'Torpaqlama', 'bool', null, null, 1, 0],
    ['color', 'Rəng', 'enum', null, ['Ağ', 'Qara', 'Bej', 'Antrasit'], 1, 0],
    ['gangs', 'Yer sayı', 'number', null, null, 1, 0]]],
  ['isiq', 'İşıqlandırma və LED', 'bulb', [
    ['lamp', 'Növ', 'enum', null, ['Lampa', 'Panel', 'Projektor', 'LED lent'], 1, 1],
    ['power', 'Güc', 'number', 'W', null, 1, 1],
    ['kelvin', 'Rəng temperaturu', 'number', 'K', null, 1, 0],
    ['lumen', 'İşıq axını', 'number', 'lm', null, 0, 0],
    ['base', 'Patron', 'enum', null, ['E27', 'E14', 'GU10', 'Yoxdur'], 1, 0],
    ['ip', 'Qoruma dərəcəsi', 'enum', null, ['IP20', 'IP44', 'IP65'], 1, 0]]],
  ['aletler', 'Elektrik alətləri', 'drill', [
    ['tool', 'Növ', 'enum', null, ['Drel', 'Perforator', 'Bolqarka', 'Şurupovert'], 1, 1],
    ['power', 'Güc', 'number', 'W', null, 1, 0],
    ['source', 'Qidalanma', 'enum', null, ['Şəbəkə 220V', 'Akkumulyator'], 1, 1],
    ['battery_v', 'Akkumulyator gərginliyi', 'number', 'V', null, 1, 0],
    ['weight', 'Çəki', 'number', 'kq', null, 0, 0]]],
  ['olcu', 'Ölçü cihazları', 'meter', [
    ['device', 'Növ', 'enum', null, ['Multimetr', 'Kleşşi-ampermetr', 'İzolyasiya testeri', 'Gərginlik indikatoru'], 1, 1],
    ['cat', 'Təhlükəsizlik kateqoriyası', 'enum', null, ['CAT II', 'CAT III', 'CAT IV'], 1, 0],
    ['max_v', 'Maks. gərginlik', 'number', 'V', null, 1, 0],
    ['true_rms', 'True RMS', 'bool', null, null, 1, 0]]],
  ['gunes', 'Günəş və ehtiyat enerji', 'solar', [
    ['item', 'Növ', 'enum', null, ['Günəş paneli', 'İnvertor', 'Akkumulyator', 'Stabilizator'], 1, 1],
    ['power', 'Güc', 'number', 'W', null, 1, 0],
    ['voltage', 'Gərginlik', 'number', 'V', null, 1, 0],
    ['panel', 'Panel tipi', 'enum', null, ['Monokristal', 'Polikristal'], 1, 0],
    ['capacity', 'Tutum', 'number', 'Ah', null, 1, 0]]],
  ['montaj', 'Montaj aksesuarları', 'box', [
    ['item', 'Növ', 'enum', null, ['Qofrə boru', 'Kabel kanalı', 'Montaj qutusu', 'Klemma', 'İzolyasiya lenti'], 1, 1],
    ['size', 'Ölçü', 'number', 'mm', null, 1, 0],
    ['pack', 'Qablaşdırma', 'number', 'əd', null, 0, 0]]]
];

// A short, practical description per product, built from its own specs (one sentence per fact,
// so the RU/EN dictionary can translate each sentence).
const STORE_ABOUT = ['Kabel, avtomat açarlar, paylayıcı qutular və montaj materialları.', 'Rozetka, açar, LED lampa və işıqlandırma.',
  'Elektrik alətləri və ölçü cihazları ustalar üçün.', 'Günəş panelləri, invertorlar, akkumulyatorlar və stabilizatorlar.', 'Elektrik malları.'];
function describe(cat, a, warranty) {
  const out = [];
  const kw = (w) => (w >= 1000 ? `${w / 1000} kW` : `${w} W`);
  if (cat === 'kabel') {
    out.push(a.material === 'Mis' ? 'Keçirici mis, hər damar ayrıca PVC izolyasiyalıdır.' : 'Keçirici alüminium: mis kabeldən yüngül və ucuzdur.');
    out.push(`${a.cores} damar, hər biri ${a.section} mm².`);
    const sec = Number(a.section);
    out.push(sec <= 1.5 ? 'Bu en kəsiyi adətən işıqlandırma xətləri üçün seçilir.' : sec <= 2.5 ? 'Bu en kəsiyi rozetka xətləri üçün standart seçimdir.' : sec <= 6 ? 'Kondisioner, su qızdırıcısı və elektrik sobası xətləri üçün.' : 'Evə və mənzilə giriş xətti, paylayıcı qutular arası magistral üçün.');
    if (a.material !== 'Mis') out.push('Yalnız sabit çəkiliş üçündür, əyilən yerlərdə istifadə olunmur.');
    else if (a.cable_type === 'VVG-ng') out.push('Yanmayan örtük: divar içində, kabel kanalında və qofrə boruda çəkiliş üçün.');
    else if (a.cable_type === 'NYM') out.push('Bina daxilində sabit çəkiliş üçün, açıq və gizli montaja uyğundur.');
    else if (a.cable_type === 'PVS') out.push('Elastik məftil: uzadıcılar və məişət cihazlarının qoşulması üçün.');
    else if (a.cable_type === 'ShVVP') out.push('Yastı elastik məftil: işıqlandırma və kiçik məişət cihazları üçün.');
    if (a.length) out.push(`Rulonda ${a.length} m.`);
  } else if (cat === 'avtomat') {
    if (a.device === 'Avtomat açar') {
      out.push(`${a.poles} qütblü avtomat açar, nominal cərəyan ${a.current} A.`);
      out.push({ B: 'B xarakteristikası: işıqlandırma və uzun xətlər üçün.', C: 'C xarakteristikası: rozetkalar və məişət cihazları üçün ən çox seçilən növ.', D: 'D xarakteristikası: mühərriklər və böyük işəsalma cərəyanı olan avadanlıq üçün.' }[a.curve]);
      out.push(`Açma qabiliyyəti ${a.kA} kA, DIN relsinə bərkidilir.`);
    } else if (a.device === 'Diferensial avtomat') {
      out.push('Avtomat və UZO bir korpusda: həm qısaqapanmadan, həm sızma cərəyanından qoruyur.');
      out.push(`Nominal cərəyan ${a.current} A, sızma cərəyanı 30 mA.`);
    } else if (a.device === 'UZO') {
      out.push('Sızma cərəyanını görüb xətti açır, elektrik vurması riskini azaldır.');
      out.push(`Nominal cərəyan ${a.current} A, sızma cərəyanı 30 mA.`);
      out.push('Qısaqapanmadan qorumur, ona görə avtomat açarla birlikdə qoyulur.');
    } else {
      out.push(`${a.modules} modullu qutu, DIN relsi və N, PE klemmaları ilə.`);
      out.push('Mənzil, ev və kiçik ofis üçün.');
    }
  } else if (cat === 'rozetka') {
    if (a.item === 'Rozetka') {
      out.push(`Nominal cərəyan ${a.current} A, qoruma dərəcəsi ${a.ip}.`);
      if (a.gangs > 1) out.push(`${a.gangs} yerli blok, bir çərçivədə.`);
      if (a.ground) out.push('Torpaqlama kontaktı var: soyuducu, paltaryuyan və kompüter üçün uyğundur.');
      if (a.ip === 'IP44' || a.ip === 'IP54') out.push('Su sıçrayışından qorunur: vanna otağı və mətbəx üçün.');
    } else if (a.item === 'Açar') {
      out.push(`${a.gangs || 1} düyməli açar, işıqlandırma xətləri üçün.`);
      out.push(`Nominal cərəyan ${a.current} A, gizli montaj.`);
    } else {
      out.push(`${a.gangs} yerli uzadıcı${a.ground ? ', torpaqlamalı' : ''}.`);
      out.push('Ev və ofisdə bir neçə cihazı bir yerdən qoşmaq üçün.');
    }
  } else if (cat === 'isiq') {
    if (a.lamp === 'Lampa') out.push(a.lumen ? `${a.power} W LED lampa, işıq axını ${a.lumen} lm.` : `${a.power} W LED lampa.`);
    else if (a.lamp === 'Panel') out.push(`${a.power} W LED panel, asma tavana quraşdırılır.`);
    else if (a.lamp === 'Projektor') out.push(`${a.power} W LED projektor: həyət, fasad və tikinti sahəsi üçün.`);
    else out.push(`Gücü ${a.power} W/m, rulonda 5 m: mətbəx, mebel və tavan işıqlandırması üçün.`);
    if (a.kelvin) out.push(a.kelvin <= 3000 ? `${a.kelvin} K isti işıq: yataq və qonaq otağı üçün.` : a.kelvin <= 4500 ? `${a.kelvin} K neytral işıq: mətbəx, ofis və dəhliz üçün.` : `${a.kelvin} K soyuq işıq: anbar, emalatxana və ofis üçün.`);
    if (a.base && a.base !== 'Yoxdur') out.push(`Patron ${a.base}.`);
    if (a.ip && a.ip !== 'IP20') out.push(`Qoruma dərəcəsi ${a.ip}: çöldə istifadə oluna bilər.`);
  } else if (cat === 'aletler') {
    const pw = a.power ? `${a.power} W ` : '';
    if (a.tool === 'Drel') out.push(`${pw}şəbəkə dreli: metal, ağac və kərpicdə deşik açmaq üçün.`.replace(/^./, (c) => c.toUpperCase()));
    else if (a.tool === 'Perforator') out.push(`${pw}perforator: beton və kərpicdə deşik açmaq, yonmaq üçün.`.replace(/^./, (c) => c.toUpperCase()));
    else if (a.tool === 'Bolqarka') out.push(`${pw}bolqarka: metal və daş kəsmək, təmizləmək üçün.`.replace(/^./, (c) => c.toUpperCase()));
    else out.push(a.battery_v ? `${a.battery_v} V akkumulyatorlu şurupovert: vint bağlamaq və kiçik deşiklər üçün.` : 'Şurupovert: vint bağlamaq və kiçik deşiklər üçün.');
    if (a.weight) out.push(`Çəkisi ${a.weight} kq.`);
  } else if (cat === 'olcu') {
    out.push({ 'Multimetr': 'Gərginliyi, cərəyanı və müqaviməti ölçür.', 'Kleşşi-ampermetr': 'Cərəyanı xətti açmadan, naqili qısqacla tutaraq ölçür.', 'İzolyasiya testeri': 'Kabel və avadanlığın izolyasiya müqavimətini yoxlayır.', 'Gərginlik indikatoru': 'Xətdə gərginlik olub-olmadığını tez göstərir.' }[a.device]);
    if (a.max_v) out.push(`Ən çox ${a.max_v} V.`);
    if (a.cat) out.push(`Təhlükəsizlik kateqoriyası ${a.cat}.`);
    if (a.true_rms) out.push('True RMS: qeyri-sinusoidal cərəyanı da düzgün ölçür.');
  } else if (cat === 'gunes') {
    if (a.item === 'İnvertor') { out.push(`${kw(a.power)} invertor, çıxış gərginliyi ${a.voltage} V.`); out.push('Günəş panellərinin və akkumulyatorun enerjisini ev şəbəkəsinə verir.'); }
    else if (a.item === 'Akkumulyator') { out.push(`${a.voltage} V, ${a.capacity} Ah akkumulyator.`); out.push('Gündüz yığılan enerjini gecə və işıq kəsiləndə istifadə etmək üçün saxlayır.'); }
    else if (a.item === 'Günəş paneli') { out.push(`${kw(a.power)} günəş paneli.`); out.push(a.panel === 'Polikristal' ? 'Polikristal: daha ucuz, geniş dam üçün.' : 'Monokristal: kiçik sahədə daha çox enerji verir.'); }
    else { out.push(`${kw(a.power)} gücə qədər yükü gərginlik dəyişmələrindən qoruyur.`); out.push('Soyuducu, kombi və kompüter üçün.'); }
  } else if (cat === 'montaj') {
    out.push({ 'Qofrə boru': `Diametri ${a.size} mm, rulonda ${a.pack} m.`, 'Kabel kanalı': `Eni ${a.size} mm, ${a.pack} ədəd.`, 'Montaj qutusu': `Diametri ${a.size} mm, ${a.pack} ədəd.`, 'Klemma': `${a.size} mm² naqil üçün, ${a.pack} ədəd.`, 'İzolyasiya lenti': `Eni ${a.size} mm, ${a.pack} ədəd.` }[a.item]);
    out.push({ 'Qofrə boru': 'Kabeli divar içində və tavanda qorumaq üçün.', 'Kabel kanalı': 'Açıq çəkilişdə kabeli səliqəli gizlədir.', 'Montaj qutusu': 'Rozetka və açarı divara bərkitmək üçün.', 'Klemma': 'Naqilləri lehimsiz və etibarlı birləşdirir.', 'İzolyasiya lenti': 'Naqil birləşmələrini izolyasiya etmək və işarələmək üçün.' }[a.item]);
  }
  out.push(`Rəsmi zəmanət ${warranty} ay.`);
  return out.filter(Boolean).join(' ');
}

// [category, seller#, brand, title, price AZN, oldPrice, stock, warranty, country, attrs, part]
const P = [];
const add = (...a) => P.push(a);
for (const [s, c, br, t, pr, len] of [['2.5', 3, 'Prysmian', 'VVG-ng', 2.1, 100], ['1.5', 3, 'Prysmian', 'VVG-ng', 1.45, 100], ['4', 3, 'Nexans', 'NYM', 3.6, 50], ['6', 3, 'Nexans', 'NYM', 5.2, 50], ['2.5', 2, 'IEK', 'PVS', 1.65, 100], ['10', 4, 'Prysmian', 'VVG-ng', 14.9, 50], ['16', 4, 'Nexans', 'NYM', 23.5, 50], ['1.5', 2, 'IEK', 'ShVVP', 0.95, 100]]) {
  add('kabel', 1, br, `Kabel ${t} ${c}×${s} mm² mis, ${len} m`, +(pr * len).toFixed(2), s === '2.5' && t === 'VVG-ng' ? +(pr * len * 1.15).toFixed(2) : null, 40, 12, br === 'IEK' ? 'Rusiya' : 'Türkiyə', { section: s, cores: c, material: 'Mis', cable_type: t, length: len }, `${t}-${c}x${s}`);
}
add('kabel', 1, 'IEK', 'Kabel AVVG 4×16 mm² alüminium, 50 m', 182, null, 8, 12, 'Rusiya', { section: '16', cores: 4, material: 'Alüminium', cable_type: 'VVG-ng', length: 50 }, 'AVVG-4x16');
for (const [br, a, poles, kA, curve, price, part] of [['ABB', 16, 1, 6, 'C', 9.8, 'S201-C16'], ['ABB', 25, 1, 6, 'C', 10.4, 'S201-C25'], ['Schneider Electric', 16, 1, 4.5, 'C', 7.9, 'EZ9F34116'], ['Schneider Electric', 32, 3, 4.5, 'C', 31, 'EZ9F34332'], ['Hager', 10, 1, 6, 'B', 11.5, 'MBN110'], ['IEK', 20, 1, 4.5, 'C', 3.6, 'MVA20-1-020-C'], ['EKF', 63, 3, 4.5, 'C', 24.9, 'mcb4763-3-63C'], ['ABB', 40, 4, 10, 'D', 96, 'S204-D40']]) {
  add('avtomat', 1, br, `Avtomat açar ${poles}P ${curve}${a} ${kA} kA`, price, a === 16 && br === 'ABB' ? 11.9 : null, 60, br === 'IEK' || br === 'EKF' ? 24 : 36, br === 'ABB' ? 'Almaniya' : br === 'Hager' ? 'Fransa' : br === 'Schneider Electric' ? 'Hindistan' : 'Çin', { device: 'Avtomat açar', current: a, poles, kA, curve }, part);
}
add('avtomat', 1, 'ABB', 'Diferensial avtomat DS201 C16 30 mA', 78, 89, 15, 36, 'Almaniya', { device: 'Diferensial avtomat', current: 16, poles: 2, kA: 6, curve: 'C' }, 'DS201-C16-AC30');
add('avtomat', 1, 'Schneider Electric', 'UZO Easy9 2P 40A 30 mA', 54, null, 12, 24, 'Hindistan', { device: 'UZO', current: 40, poles: 2 }, 'EZ9R34240');
add('avtomat', 1, 'Hager', 'Paylayıcı qutu Volta 24 modul, daxili montaj', 118, null, 6, 24, 'Almaniya', { device: 'Paylayıcı qutu', modules: 24 }, 'VU24UA');
add('avtomat', 1, 'IEK', 'Paylayıcı qutu ShRN 12 modul, IP31', 21.5, null, 20, 12, 'Çin', { device: 'Paylayıcı qutu', modules: 12 }, 'MKP42-N-12');
for (const [br, item, a, ip, g, col, gangs, price, line] of [['Legrand', 'Rozetka', 16, 'IP20', true, 'Ağ', 1, 6.4, 'Valena Life'], ['Legrand', 'Rozetka', 16, 'IP20', true, 'Antrasit', 2, 14.9, 'Valena Life'], ['Schneider Electric', 'Rozetka', 16, 'IP20', true, 'Bej', 1, 5.1, 'Asfora'], ['Schneider Electric', 'Açar', 10, 'IP20', false, 'Ağ', 2, 6.2, 'Asfora'], ['Viko', 'Açar', 10, 'IP20', false, 'Qara', 1, 3.9, 'Karre'], ['Viko', 'Rozetka', 16, 'IP44', true, 'Ağ', 1, 7.5, 'Karre IP44'], ['Legrand', 'Açar', 10, 'IP44', false, 'Ağ', 1, 9.8, 'Plexo'], ['Viko', 'Uzadıcı', 16, 'IP20', true, 'Ağ', 4, 18.5, '3 m']]) {
  add('rozetka', 2, br, `${item} ${br} ${line}, ${gangs > 1 ? gangs + ' yerli, ' : ''}${col.toLowerCase()}${g ? ', torpaqlamalı' : ''}`, price, br === 'Legrand' && gangs === 2 ? 17.5 : null, 80, 24, br === 'Viko' ? 'Türkiyə' : 'Fransa', { item, current: a, ip, ground: g, color: col, gangs });
}
for (const [br, lamp, w, k, lm, base, ip, price] of [['Philips', 'Lampa', 9, 3000, 806, 'E27', 'IP20', 3.2], ['Philips', 'Lampa', 13, 6500, 1521, 'E27', 'IP20', 4.9], ['Osram', 'Lampa', 7, 4000, 600, 'E14', 'IP20', 3.5], ['Osram', 'Lampa', 5, 3000, 350, 'GU10', 'IP20', 3.1], ['Feron', 'Panel', 36, 4000, 3240, 'Yoxdur', 'IP20', 22], ['Philips', 'Panel', 34, 6500, 3400, 'Yoxdur', 'IP20', 39], ['Feron', 'Projektor', 50, 6500, 4500, 'Yoxdur', 'IP65', 26.5], ['Osram', 'Projektor', 100, 4000, 11000, 'Yoxdur', 'IP65', 79], ['Feron', 'LED lent', 14, 3000, 1200, 'Yoxdur', 'IP65', 12.9]]) {
  add('isiq', 2, br, lamp === 'LED lent' ? `LED lent ${w} W/m ${k}K IP65, 5 m` : `LED ${lamp.toLowerCase()} ${br} ${w} W ${k}K${base !== 'Yoxdur' ? ' ' + base : ''}`, price, lamp === 'Lampa' && br === 'Philips' ? +(price * 1.3).toFixed(2) : null, 150, 24, br === 'Feron' ? 'Çin' : 'Polşa', { lamp, power: w, kelvin: k, lumen: lm, base, ip });
}
for (const [br, tool, w, src, v, kg, price, part] of [['Bosch', 'Drel', 600, 'Şəbəkə 220V', null, 1.8, 129, 'GSB 600'], ['Bosch', 'Perforator', 800, 'Şəbəkə 220V', null, 2.9, 289, 'GBH 2-26'], ['Makita', 'Perforator', 800, 'Şəbəkə 220V', null, 2.8, 309, 'HR2470'], ['Makita', 'Şurupovert', null, 'Akkumulyator', 18, 1.7, 349, 'DDF485'], ['DeWalt', 'Şurupovert', null, 'Akkumulyator', 18, 1.6, 389, 'DCD791'], ['Bosch', 'Bolqarka', 750, 'Şəbəkə 220V', null, 1.9, 119, 'GWS 750-125'], ['Ingco', 'Drel', 500, 'Şəbəkə 220V', null, 1.6, 49, 'ID5008'], ['Ingco', 'Şurupovert', null, 'Akkumulyator', 12, 1.1, 89, 'CDLI1201']]) {
  const at = { tool, source: src, weight: kg }; if (w) at.power = w; if (v) at.battery_v = v;
  add('aletler', 3, br, `${tool} ${br} ${part}`, price, br === 'Bosch' && tool === 'Perforator' ? 329 : null, 10, 12, br === 'Ingco' ? 'Çin' : 'Almaniya', at, part);
}
for (const [br, device, cat, v, rms, price, part] of [['Fluke', 'Multimetr', 'CAT III', 600, true, 459, '117'], ['Fluke', 'Kleşşi-ampermetr', 'CAT IV', 1000, true, 529, '323'], ['UNI-T', 'Multimetr', 'CAT II', 600, false, 39, 'UT33D+'], ['UNI-T', 'Kleşşi-ampermetr', 'CAT III', 600, true, 89, 'UT204+'], ['UNI-T', 'İzolyasiya testeri', 'CAT III', 1000, false, 245, 'UT502A'], ['Fluke', 'Gərginlik indikatoru', 'CAT IV', 1000, false, 69, 'T90']]) {
  add('olcu', 3, br, `${device} ${br} ${part}`, price, br === 'UNI-T' && device === 'Multimetr' ? 45 : null, 12, 12, br === 'Fluke' ? 'ABŞ' : 'Çin', { device, cat, max_v: v, true_rms: rms }, part);
}
for (const [br, item, w, v, panel, ah, price, part] of [['Huawei', 'İnvertor', 5000, 230, null, null, 1890, 'SUN2000-5KTL'], ['Deye', 'İnvertor', 6000, 230, null, null, 1650, 'SUN-6K-SG04LP1'], ['Deye', 'Akkumulyator', null, 51.2, null, 100, 2350, 'SE-G5.1 Pro'], ['Huawei', 'Akkumulyator', null, 51.2, null, 100, 3290, 'LUNA2000-5'], ['Deye', 'Günəş paneli', 550, 41.6, 'Monokristal', null, 239, 'M10-550'], ['Huawei', 'Günəş paneli', 450, 41, 'Monokristal', null, 215, 'M450'], ['Deye', 'Günəş paneli', 330, 37, 'Polikristal', null, 149, 'P330'], ['Schneider Electric', 'Stabilizator', 3000, 230, null, null, 289, 'APC LS3000']]) {
  const at = { item, voltage: v }; if (w) at.power = w; if (panel) at.panel = panel; if (ah) at.capacity = ah;
  add('gunes', 4, br, `${item} ${br} ${part}${w ? ' ' + (w >= 1000 ? w / 1000 + ' kW' : w + ' W') : ''}`, price, item === 'İnvertor' && br === 'Deye' ? 1790 : null, 7, item === 'Günəş paneli' ? 120 : 60, 'Çin', at, part);
}
for (const [br, item, size, pack, price] of [['IEK', 'Qofrə boru', 20, 100, 18], ['IEK', 'Qofrə boru', 16, 100, 14.5], ['EKF', 'Kabel kanalı', 25, 20, 26], ['Schneider Electric', 'Montaj qutusu', 68, 50, 19.5], ['Hager', 'Klemma', 4, 100, 34], ['IEK', 'İzolyasiya lenti', 19, 10, 6.5]]) {
  add('montaj', 1, br, `${item} ${br} ${size} mm, ${pack} ${item === 'Qofrə boru' || item === 'Kabel kanalı' ? (item === 'Qofrə boru' ? 'm' : 'm') : 'əd'}`, price, null, 200, 12, br === 'Hager' ? 'Almaniya' : 'Çin', { item, size, pack });
}

const SELLERS = [
  ['Volt Elektrik', 'company', '1402345671', 'AZ21NABZ00000000137010001944', 'Bakı, Nərimanov r., Təbriz küç. 12', '+994501112233', 'approved', 500, 15000, 'Bakı, Nərimanov r., Təbriz küç. 12 (anbar)'],
  ['İşıq Evi', 'entrepreneur', '2201987654', 'AZ77PAHA40060AZNHC0100067890', 'Bakı, Yasamal r., Şərifzadə küç. 45', '+994552223344', 'approved', 400, 8000, ''],
  ['Usta Alətlər', 'company', '1700456123', 'AZ65IBAZ38150019448120371109', 'Sumqayıt, 9-cu mkr., 21', '+994703334455', 'approved', 700, 20000, 'Sumqayıt, 9-cu mkr., 21'],
  ['Günəş Enerji Həlləri', 'company', '1301234567', 'AZ55AIIB40050019441100059201', 'Bakı, Xətai r., Babək pr. 88', '+994774445566', 'approved', 2000, 50000, ''],
  ['Yeni Elektrik', 'entrepreneur', '2309876543', 'AZ09CAPN00000000000012345678', 'Gəncə, Atatürk pr. 15', '+994515556677', 'pending', 500, 15000, '']
];

// passwords: a map email -> stored PBKDF2 hash (each account its own password), or one plain `password` for tests.
// An account with neither gets a hash that never matches, so it cannot sign in until a password is set.
// admin: false leaves the sample administrator out (the live shop has a real one).
export async function seed(db, { password = null, hashes = {}, iterations = 120000, admin = true } = {}) {
  const t = new Date().toISOString();
  await db.exec('BEGIN');
  try {
    await db.run("INSERT INTO settings (key, value) VALUES ('hold_days','14'), ('vat_bps','1800')");
    await db.run("INSERT INTO commission_rules (scope, ref_id, pct_bps) VALUES ('default', NULL, 1000)");
    for (const [i, [slug, name, icon, attrs]] of CATS.entries()) {
      const cid = Number((await db.run('INSERT INTO categories (slug, name, icon, sort) VALUES (?,?,?,?)', [slug, name, icon, i])).lastInsertRowid);
      for (const [j, [key, label, type, unit, vals, filt, req]] of attrs.entries()) await db.run('INSERT INTO attribute_definitions (category_id, key, label, type, unit, enum_values, filterable, required, sort) VALUES (?,?,?,?,?,?,?,?,?)',
        [cid, key, label, type, unit, vals ? JSON.stringify(vals) : null, filt, req, j]);
    }
    // seller terms chosen 19 Dec 2026: rate per category, 10% for anything else
    for (const [slug, bps] of [['gunes', 400], ['kabel', 500], ['avtomat', 600], ['aletler', 800], ['olcu', 900], ['rozetka', 1000], ['montaj', 1000], ['isiq', 1200]])
      await db.run("INSERT INTO commission_rules (scope, ref_id, pct_bps) VALUES ('category', (SELECT id FROM categories WHERE slug=?), ?)", [slug, bps]);
    const users = [...(admin ? [['admin@demo.az', 'Platforma admini', 'admin', '+994500000001']] : []), ['alici@demo.az', 'Rəşad Məmmədov', 'buyer', '+994501234567'],
      ...SELLERS.map((s, i) => [`satici${i + 1}@demo.az`, s[0] + ' sahibi', 'seller', s[5]])];
    const ids = {};
    for (const [email, name, role, phone] of users) {
      const hash = hashes[email] || (password ? await hashPassword(password, iterations) : 'locked$');
      ids[email] = Number((await db.run('INSERT INTO users (email, phone, name, password_hash, role, created_at) VALUES (?,?,?,?,?,?)', [email, phone, name, hash, role, t])).lastInsertRowid);
    }
    for (const [i, [name, lt, voen, iban, addr, phone, status, fee, free, pickup]] of SELLERS.entries()) {
      const slug = name.toLowerCase().replace(/ş/g, 's').replace(/ə/g, 'e').replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-');
      const sid = Number((await db.run(`INSERT INTO sellers (store_name, slug, legal_type, voen, iban, legal_address, contact_phone, status, delivery_fee_qepik, free_delivery_from_qepik, pickup_address, trusted, description, return_policy, created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [name, slug, lt, voen, iban, addr, phone, status, fee, free, pickup, i === 0 ? 1 : 0,
        STORE_ABOUT[i], 'Açılmamış mal 14 gün ərzində qaytarılır.', t])).lastInsertRowid);
      await db.run('INSERT INTO seller_members (seller_id, user_id, role) VALUES (?,?,?)', [sid, ids[`satici${i + 1}@demo.az`], 'owner']);
    }
    const catId = Object.fromEntries((await db.all('SELECT id, slug FROM categories')).map((c) => [c.slug, c.id]));
    const attrId = {}; for (const a of await db.all('SELECT id, category_id, key, type FROM attribute_definitions')) attrId[a.category_id + ':' + a.key] = a;
    const brandId = async (name) => { const b = await db.get('SELECT id FROM brands WHERE name=?', [name]); return b ? b.id : Number((await db.run('INSERT INTO brands (name) VALUES (?)', [name])).lastInsertRowid); };
    let n = 0;
    for (const [cat, sellerNo, brand, title, price, old, stock, warranty, country, attrs, part] of P) {
      n++;
      const pid = Number((await db.run(`INSERT INTO products (seller_id, category_id, brand_id, title, description, sku, part_number, ean, price_qepik, compare_at_qepik, stock, warranty_months, country, status, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [sellerNo, catId[cat], await brandId(brand), title, describe(cat, attrs, warranty), 'SKU-' + String(n).padStart(4, '0'),
        part || null, '48' + String(60000000000 + n * 7919).slice(0, 11), Math.round(price * 100), old ? Math.round(old * 100) : null, n % 11 === 0 ? 3 : stock, warranty, country, n === 5 ? 'pending' : 'approved', t, t])).lastInsertRowid);
      for (const [k, v] of Object.entries(attrs)) {
        const a = attrId[catId[cat] + ':' + k]; if (!a) throw new Error('seed attr ' + k);
        await db.run('INSERT INTO product_attribute_values (product_id, attribute_id, num_value, text_value, bool_value) VALUES (?,?,?,?,?)',
          [pid, a.id, a.type === 'number' ? Number(v) : null, a.type === 'enum' || a.type === 'text' ? String(v) : null, a.type === 'bool' ? (v ? 1 : 0) : null]);
      }
    }
    await db.run('UPDATE products SET views = 2 + (id * 5) % 7'); // realistic demo traffic for dashboards
    await db.exec('COMMIT');
  } catch (e) { await db.exec('ROLLBACK'); throw e; }
}

// A few orders through the real API so dashboards are not empty.
export async function seedOrders(app) {
  const call = (method, path, body, token) => app.handle({ method, path, body, token, query: {} });
  const login = (email) => app.internals.sessionFor(email, email.startsWith('alici') ? 'buyer' : 'seller');
  const buyer = await login('alici@demo.az');
  const buyerInfo = { name: 'Rəşad Məmmədov', phone: '+994501234567', city: 'Bakı', address: 'Nizami r., Füzuli küç. 20, mənzil 14' };
  const o1 = await call('POST', '/checkout', { items: [{ productId: 1, qty: 2 }, { productId: 10, qty: 4 }, { productId: 30, qty: 6 }], buyer: buyerInfo, paymentMethod: 'card' }, buyer);
  await call('POST', `/payments/${o1.body.paymentRef}/mock-pay`, { outcome: 'success' });
  const o2 = await call('POST', '/checkout', { items: [{ productId: 40, qty: 1 }], buyer: buyerInfo, paymentMethod: 'cod' }, buyer);
  const o3 = await call('POST', '/checkout', { items: [{ productId: 11, qty: 3 }, { productId: 61, qty: 2 }], buyer: { ...buyerInfo, name: 'Leyla Əliyeva', phone: '+994552001122' }, paymentMethod: 'card' }, null);
  await call('POST', `/payments/${o3.body.paymentRef}/mock-pay`, { outcome: 'success' });
  const s1 = await login('satici1@demo.az'); const s3 = await login('satici3@demo.az');
  const so = async (tok) => (await call('GET', '/seller/orders', null, tok)).body;
  for (const x of await so(s1)) {
    if (x.number === o1.body.number) for (const [to, extra] of [['accepted'], ['packed'], ['shipped', { tracking: 'AZP-104233' }], ['delivered']]) await call('POST', `/seller/orders/${x.id}/status`, { to, ...extra }, s1);
    if (x.number === o3.body.number) await call('POST', `/seller/orders/${x.id}/status`, { to: 'accepted' }, s1);
  }
  for (const x of await so(s3)) if (x.number === o2.body.number) await call('POST', `/seller/orders/${x.id}/status`, { to: 'accepted' }, s3);
  return [o1.body.number, o2.body.number, o3.body.number];
}
