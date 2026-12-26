// Info pages: about, delivery, returns, contact, public offer, privacy.
// Shared by the app (public/app.js) and the build (demo/prerender.js), so the text lives in one place.
// Company details come from site-config.js; until they are filled in, a [placeholder] shows instead.
import { SITE } from './site-config.js';

const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const v = (val, label) => (val ? h(val) : `<span class="tbd">[${h(label)}]</span>`);
export const waLink = () => (SITE.whatsapp ? 'https://wa.me/' + String(SITE.whatsapp).replace(/\D/g, '') : '');
// +994 10 313 00 17
const waShow = () => String(SITE.whatsapp).replace(/\D/g, '').replace(/^(994)(\d{2})(\d{3})(\d{2})(\d{2})$/, '+$1 $2 $3 $4 $5');
const telLink = () => (SITE.phone ? `<a href="tel:${h(SITE.phone.replace(/[^\d+]/g, ''))}">${h(SITE.phone)}</a>` : v('', 'telefon nömrəsi'));
const mailLink = () => (SITE.email ? `<a href="mailto:${h(SITE.email)}">${h(SITE.email)}</a>` : v('', 'e-poçt'));

const company = () => `<dl class="req">
  <dt>Şirkət</dt><dd>${v(SITE.company, 'şirkətin hüquqi adı')}</dd>
  <dt>VÖEN</dt><dd>${v(SITE.voen, 'VÖEN')}</dd>
  <dt>Ünvan</dt><dd>${v(SITE.address, 'hüquqi ünvan')}</dd>
  <dt>Telefon</dt><dd>${telLink()}</dd>
  <dt>E-poçt</dt><dd>${mailLink()}</dd>
</dl>`;
const contacts = () => `<dl class="req">
  <dt>Telefon</dt><dd>${telLink()}</dd>
  <dt>WhatsApp</dt><dd>${SITE.whatsapp ? `<a href="${waLink()}" target="_blank" rel="noopener">${h(waShow())}</a>` : v('', 'WhatsApp nömrəsi')}</dd>
  <dt>E-poçt</dt><dd>${mailLink()}</dd>
  <dt>İş saatları</dt><dd>${v(SITE.hours, 'iş saatları')}</dd>
  <dt>Ünvan</dt><dd>${v(SITE.address, 'ofis ünvanı')}</dd>
</dl>`;
const a = (path, text) => `<a href="${path}" data-go="${path}">${text}</a>`;

export const PAGES = {
  about: {
    title: 'Haqqımızda', desc: 'Lucemoon: Azərbaycanda elektrik malları üçün marketpleys. Yoxlanmış mağazalar, texniki göstəricilərə görə axtarış, bir səbətdə bir neçə mağaza.',
    body: () => `<p class="lead">Lucemoon elektrik malları üçün marketpleysdir: kabel, avtomat açar, rozetka, işıqlandırma, alətlər və günəş enerjisi avadanlığı bir yerdə.</p>
<h2>Necə işləyir</h2>
<p>Məhsulları müstəqil mağazalar satır. Hər mağaza qoşulmazdan əvvəl VÖEN və bank rekvizitləri ilə yoxlanılır, hər məhsul satışa çıxmazdan əvvəl moderasiyadan keçir.</p>
<p>Bir səbətə bir neçə mağazanın malını yığa bilərsiniz. Sifariş mağazalar üzrə bölünür, hər mağaza öz hissəsini özü göndərir.</p>
<p>Axtarış texniki göstəriciləri başa düşür: en kəsiyi, cərəyan, qütb sayı, güc. Rus dilində və səhvlə yazılan sözləri də tanıyır.</p>
<h2>Rekvizitlər</h2>${company()}
<p>Mağaza açmaq istəyirsiniz? ${a('/sell', 'Satıcılar üçün')}</p>`
  },
  delivery: {
    title: 'Çatdırılma və ödəniş', desc: 'Lucemoon-da çatdırılma və ödəniş: hər mağazanın öz çatdırılma qiyməti, pulsuz çatdırılma həddi, mağazadan götürmə, ödəniş üsulları.',
    body: () => `<h2>Çatdırılma</h2>
<p>Hər mağaza çatdırılmanı özü edir və qiymətini özü təyin edir. Çatdırılma qiyməti və pulsuz çatdırılma həddi məhsul səhifəsində və səbətdə göstərilir.</p>
<p>Səbətdə bir neçə mağazanın malı varsa, hər mağaza öz hissəsini ayrıca göndərir və çatdırılma hər mağaza üçün ayrıca hesablanır.</p>
<p>Bir çox mağazada malı anbardan özünüz götürə bilərsiniz. Bu halda çatdırılma pulsuzdur, ünvan səbətdə yazılır.</p>
<p>Sifarişin vəziyyətini sifariş nömrəsi və telefonla yoxlaya bilərsiniz: ${a('/track', 'Sifarişi izlə')}</p>
<h2>Ödəniş</h2>
${SITE.cards === false ? '' : '<p>Kartla onlayn ödəniş bankın təhlükəsiz səhifəsində edilir. Kart məlumatları Lucemoon-da saxlanmır.</p>\n'}<p>Qapıda nağd ödəniş: pulu malı alanda kuryerə verirsiniz.</p>
<p>Bütün qiymətlər manatla (AZN) göstərilir.</p>`
  },
  returns: {
    title: 'Qaytarma və zəmanət', desc: 'Lucemoon-da malın qaytarılması və dəyişdirilməsi: mağazanın qaytarma şərti, zəmanət, pulun geri qaytarılması.',
    body: () => `<p class="lead">Hər mağazanın qaytarma şərti məhsul səhifəsində, satıcı bölməsində yazılıb. Mağazaların çoxu açılmamış malı 14 gün ərzində geri qəbul edir.</p>
<h2>Malı necə qaytarmaq olar</h2>
<p>Çatdırılandan sonra 14 gün ərzində sifariş səhifəsində “Malı qaytar” düyməsini basın, malı və səbəbi seçin: ${a('/track', 'Sifarişi izlə')}</p>
<p>Mağaza sorğunu qəbul edəndən sonra malı ona qaytarırsınız. Mağaza malı alandan sonra pul geri verilir.</p>
<p>Mağaza imtina etsə və ya 3 gün ərzində cavab verməsə, sifariş səhifəsindən platformaya müraciət edə bilərsiniz. Qərarı biz veririk.</p>
<p>Fikrinizi dəyişmisinizsə, mal açılmamış, tam dəstdə və satış görünüşü pozulmamış olmalıdır.</p>
<h2>Qüsurlu mal və zəmanət</h2>
<p>Qüsurlu malı zəmanət müddətində dəyişdirmək, təmir etdirmək və ya pulunu geri almaq olar. Zəmanət müddəti məhsul səhifəsində göstərilir.</p>
<p>Qaytarma Azərbaycan Respublikasının “İstehlakçıların hüquqlarının müdafiəsi haqqında” Qanununa uyğun aparılır.</p>
<h2>Pulun qaytarılması</h2>
<p>${SITE.cards === false ? '' : 'Kartla ödənilən sifarişdə pul həmin karta qaytarılır. '}Nağd ödənişdə pulu mağaza qaytarır.</p>
<p>Mal qüsurlu və ya səhv gəlibsə və həmin mağazanın bütün mallarını qaytarırsınızsa, çatdırılma haqqı da qaytarılır.</p>
<p>Sual yaranarsa: ${a('/contact', 'Əlaqə')}</p>`
  },
  contact: {
    title: 'Əlaqə', desc: 'Lucemoon ilə əlaqə: telefon, WhatsApp, e-poçt, iş saatları və ünvan.',
    body: () => `<p class="lead">Sifariş, çatdırılma və ya qaytarma ilə bağlı sualınız varsa, bizə yazın.</p>
${contacts()}
<p>Sifarişin vəziyyətini sifariş nömrəsi və telefonla yoxlaya bilərsiniz: ${a('/track', 'Sifarişi izlə')}</p>
<p>Mağaza açmaq istəyirsiniz? ${a('/sell', 'Satıcılar üçün')}</p>`
  },
  offer: {
    title: 'İctimai oferta', desc: 'Lucemoon marketpleysindən istifadə şərtləri: alıcı, satıcı və platformanın hüquq və vəzifələri.',
    body: () => `<p class="lead">Bu sənəd Lucemoon marketpleysindən istifadə şərtlərini müəyyən edir. Saytda sifariş verməklə bu şərtləri qəbul etmiş olursunuz.</p>
<h2>1. Tərəflər</h2>
<p>Platformanın operatoru aşağıdakı şirkətdir. Malların satıcıları platformada qeydiyyatdan keçmiş müstəqil mağazalardır.</p>${company()}
<h2>2. Platformanın rolu</h2>
<p>Lucemoon alıcı ilə satıcını görüşdürən vasitəçidir. Alqı-satqı müqaviləsi alıcı ilə malı satan mağaza arasında bağlanır.</p>
<p>Malın təsviri, qiyməti, mövcudluğu, keyfiyyəti və zəmanəti üçün satıcı cavabdehdir. Platforma satıcıları yoxlayır və məhsulları moderasiyadan keçirir.</p>
<h2>3. Sifariş</h2>
<p>Sifariş səbətdən rəsmiləşdirilir. Bir neçə mağazanın malı olan sifariş mağazalar üzrə bölünür.</p>
<p>Satıcı sifarişi qəbul edəndə müqavilə bağlanmış sayılır. Mal tükənibsə, satıcı sifarişdən imtina edə bilər; bu halda ödənilmiş pul qaytarılır.</p>
<h2>4. Qiymət və ödəniş</h2>
<p>Qiymətlər manatla (AZN) göstərilir. ${SITE.cards === false ? 'Ödəniş qapıda nağd edilir.' : 'Ödəniş kartla onlayn və ya qapıda nağd edilir.'}</p>
<h2>5. Çatdırılma</h2>
<p>Çatdırılma şərtləri ayrıca səhifədə yazılıb: ${a('/delivery', 'Çatdırılma və ödəniş')}</p>
<h2>6. Qaytarma</h2>
<p>Qaytarma şərtləri ayrıca səhifədə yazılıb: ${a('/returns', 'Qaytarma və zəmanət')}</p>
<h2>7. Mübahisələr</h2>
<p>Mübahisələr əvvəlcə danışıqlar yolu ilə həll edilir. Razılıq olmadıqda Azərbaycan Respublikasının qanunvericiliyinə uyğun həll edilir.</p>
<h2>8. Şəxsi məlumatlar</h2>
<p>Şəxsi məlumatların istifadəsi ayrıca sənədlə tənzimlənir: ${a('/privacy', 'Məxfilik siyasəti')}</p>`
  },
  privacy: {
    title: 'Məxfilik siyasəti', desc: 'Lucemoon hansı şəxsi məlumatları toplayır, nə üçün istifadə edir və kimlə bölüşür.',
    body: () => `<p class="lead">Bu sənəd Lucemoon-un hansı məlumatları topladığını, nə üçün istifadə etdiyini və kimlə bölüşdüyünü izah edir.</p>
<h2>Hansı məlumatları toplayırıq</h2>
<p>Sifariş üçün: ad, telefon, şəhər və çatdırılma ünvanı. Hesab üçün: e-poçt və parol (parol açıq şəkildə saxlanmır).</p>
${SITE.googleClientId ? '<p>Google ilə daxil olsanız, Google-dan yalnız adınızı və e-poçt ünvanınızı alırıq və onları hesabınızı tanımaq üçün istifadə edirik.</p>' : ''}
<p>Satıcılardan: şirkətin adı, VÖEN, hüquqi ünvan, IBAN və əlaqə məlumatları.</p>
${SITE.cards === false ? '' : '<p>Kart məlumatları bankın səhifəsində daxil edilir və Lucemoon-da saxlanmır.</p>\n'}<h2>Nə üçün istifadə edirik</h2>
<p>Sifarişi rəsmiləşdirmək və çatdırmaq, sifarişin vəziyyəti barədə xəbər vermək, satıcılarla hesablaşmaq və saytı təkmilləşdirmək üçün.</p>
<h2>Kimlə bölüşürük</h2>
<p>Sifariş məlumatlarını yalnız həmin sifarişin malını satan mağaza ilə bölüşürük. Məlumatları satmırıq.</p>
<h2>Kukilər və statistika</h2>
<p>Səbəti, dili və girişi yadda saxlamaq üçün brauzerin yaddaşından istifadə edirik.</p>
${SITE.ga4 || SITE.metrica ? `<p>Saytdan necə istifadə edildiyini ölçmək üçün statistika xidmətindən istifadə edirik: ${[SITE.ga4 && 'Google Analytics', SITE.metrica && 'Yandex Metrica'].filter(Boolean).join(', ')}</p>` : ''}
<h2>Hüquqlarınız</h2>
<p>Məlumatlarınıza baxmaq, onları düzəltmək və ya silinməsini istəmək üçün bizə yazın. Məlumatlar “Fərdi məlumatlar haqqında” Azərbaycan Respublikasının Qanununa uyğun emal edilir.</p>
${contacts()}`
  }
};
export const PAGE_PATHS = Object.keys(PAGES).map((k) => '/' + k);
