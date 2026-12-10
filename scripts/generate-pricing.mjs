import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const origin = 'https://malowaniebielsko.pl';
const home = await readFile(resolve(root, 'dist/index.html'), 'utf8');
const R = JSON.parse(await readFile(resolve(root, 'content/stawki.json'), 'utf8'));
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const relative = html => html.replaceAll('href="#', 'href="../index.html#')
  .replaceAll('src="assets/', 'src="../assets/')
  .replaceAll('href="cennik/#', 'href="#').replaceAll('href="cennik/"', 'href="./" aria-current="page"');
const header = relative(home.match(/  <header[\s\S]*?<\/header>/)[0]);
const menu = relative(home.match(/  <dialog class="menu-dialog"[\s\S]*?<\/dialog>/)[0]);
const footer = relative(home.match(/  <footer class="site-footer"[\s\S]*?<\/footer>/)[0]);

const r = ([a, b]) => `${a}–${b} zł/m²`;
const m = R.malowanie, g = R.gladzie.podloza;
const rows = [
  ['Malowanie ścian i sufitów na biało (mieszkanie, dom)', r(m.prywatny)],
  ['Malowanie w kolorze, 2–3 kolory (mieszkanie, dom)', r(m.prywatny.map(v => Math.round(v * m.kolory.kilka.mnoznik)))],
  ['Malowanie biur', r(m.biuro)],
  [`Malowanie hal i magazynów (natrysk, od ${m.halaMinimalnyMetraz} m²)`, r(m.hala)],
  ['Malowanie lokali usługowych', r(m.lokal)],
  ...Object.entries(g).filter(([k]) => k !== 'nie_wiem').map(([, v]) => [`Gładź + malowanie na gotowo — ${v.nazwa[0].toLowerCase() + v.nazwa.slice(1)}`, r(v.zMalowaniem)]),
  ...Object.entries(g).filter(([k]) => k !== 'nie_wiem').map(([, v]) => [`Sama gładź — ${v.nazwa[0].toLowerCase() + v.nazwa.slice(1)}`, r(v.sama)]),
  ...Object.values(R.sufityGK.poziomy).map(v => [`Sufit podwieszany G-K — ${v.nazwa.toLowerCase()}`, r(v.stawka)]),
  [R.sufityGK.wnekaLED.nazwa, R.sufityGK.wnekaLED.stawka.join('–') + ' zł/mb'],
  [R.sufityGK.wnekaKarnisz.nazwa, R.sufityGK.wnekaKarnisz.stawka.join('–') + ' zł/mb'],
  [R.sufityGK.zbrojenieTasma.nazwa, r(R.sufityGK.zbrojenieTasma.stawka)],
  ['Ścianki działowe i zabudowy G-K', r(R.zabudowyGK.stawka)],
  ['Tapetowanie (tapeta klienta)', r(R.tapetowanie.stawka)]
];
const UPDATED = '2026-12-10', UPDATED_LABEL = 'grudzień 2026';
const pln = v => (Math.round(v / 50) * 50).toLocaleString('pl-PL');
const span = ([a, b], area) => `${pln(a * area)}–${pln(b * area)} zł`;
// powierzchnia ścian + sufitów ≈ 3,4 × powierzchnia podłogi (wysokość ok. 2,6 m)
const examples = [
  ['Pokój 20 m²', 65],
  ['Mieszkanie 50 m²', 170],
  ['Mieszkanie 70 m²', 240],
  ['Dom 120 m²', 400]
];
const exampleRows = examples.map(([n, area]) => [n, span(m.prywatny, area), span(g.gipsowy.zMalowaniem, area)]);
const faq = [
  ['Ile za metr malowania w Bielsku-Białej?', `Malowanie ścian i sufitów na biało kosztuje u nas ${r(m.prywatny)} netto, razem z farbą, gruntem, zabezpieczeniem i sprzątaniem. Malowanie w 2–3 kolorach to ${r(m.prywatny.map(v => Math.round(v * m.kolory.kilka.mnoznik)))}.`],
  ['Ile kosztuje malowanie pokoju 20 m²?', `Pokój o podłodze 20 m² ma zwykle ok. 65 m² ścian i sufitu. Malowanie na biało z materiałem to orientacyjnie ${span(m.prywatny, 65)} netto. Przy pojedynczym pokoju obowiązuje minimalna wartość zlecenia ${R.minimalneZlecenie} zł netto.`],
  ['Ile kosztuje 1 m² szpachlowania z malowaniem?', `Gładź z malowaniem na gotowo kosztuje ${r(g.gipsowy.zMalowaniem)} netto na tynku gipsowym i ${r(g.stare.zMalowaniem)} na starych, pomalowanych ścianach — z gruntowaniem, akrylami, szlifowaniem i farbą.`],
  ['Ile kosztuje malowanie mieszkania w Bielsku-Białej?', `Malowanie ścian i sufitów na biało, razem z materiałami, to orientacyjnie ${r(m.prywatny)} netto. Mieszkanie 50 m² to zwykle ok. 170 m² ścian i sufitów. Dokładną cenę podajemy po bezpłatnych oględzinach.`],
  ['Ile kosztują gładzie z malowaniem na gotowo?', `Na tynku gipsowym to orientacyjnie ${r(g.gipsowy.zMalowaniem)} netto, ze wszystkimi materiałami: zabezpieczeniem, gruntowaniem, akrylami, gładzią, szlifowaniem i malowaniem.`],
  ['Ile kosztuje sufit podwieszany z płyt G-K?', `Sufit jednopoziomowy to orientacyjnie ${r(R.sufityGK.poziomy.jeden.stawka)} netto z materiałem (konstrukcja, płyty, montaż). Wnęka pod LED kosztuje ${R.sufityGK.wnekaLED.stawka.join('–')} zł/mb, wnęka karniszowa ${R.sufityGK.wnekaKarnisz.stawka.join('–')} zł/mb. Gładź i malowanie liczone są osobno.`],
  ['Czy mogę zamówić kilka usług naraz?', 'Tak. W kalkulatorze zaznaczysz np. sufity G-K z wnękami, zbrojenie połączeń taśmą, gładzie na ścianach i sufitach, malowanie i tapetę na jednej ścianie — policzymy wszystko razem.'],
  ['Od czego zależy cena gładzi?', 'Najbardziej od podłoża (tynk gipsowy, cementowo-wapienny, płyty G-K czy stare pomalowane ściany), jego stanu, liczby warstw i wymaganego standardu Q1–Q4.'],
  ['Czy ceny zawierają materiały?', 'Tak. Wszystkie ceny w cenniku i w kalkulatorze są z materiałami: zabezpieczenie powierzchni, grunty, akryle, gładź i farba.'],
  ['Czy ceny są netto czy brutto?', R.vatInfo],
  ['Czy wycena jest płatna?', 'Nie. Oględziny i wycena w Bielsku-Białej i okolicach są bezpłatne. Możesz też przesłać zdjęcia przez formularz.']
];
const schema = {
  '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': `${origin}/cennik/`, name: 'Cennik malowania i gładzi w Bielsku-Białej', inLanguage: 'pl-PL',
      dateModified: UPDATED, isPartOf: { '@id': `${origin}/#witryna` }, about: { '@id': `${origin}/#firma` } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Strona główna', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Cennik', item: `${origin}/cennik/` }] },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }
  ]
};
const ratesJson = JSON.stringify(R).replaceAll('<', '\\u003c');

const html = `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#e3f0ef">
  <meta name="color-scheme" content="light dark">
  <script src="../appearance.js?v=12"></script>
  <title>Cennik malowania i gładzi — cena za m² | Bielsko-Biała | Malowanie Bielsko</title>
  <meta name="description" content="Malowanie ścian od ${m.prywatny[0]} zł/m², gładź z malowaniem od ${g.gipsowy.zMalowaniem[0]} zł/m² — ceny z materiałem, przykłady dla pokoju i mieszkania oraz kalkulator. Bielsko-Biała i okolice.">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${origin}/cennik/">
  <meta property="og:title" content="Cennik malowania i gładzi — cena za m² | Bielsko-Biała">
  <meta property="og:description" content="Policz orientacyjną cenę malowania i gładzi w kilka kliknięć i wyślij zdjęcia do dokładnej wyceny.">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${origin}/cennik/">
  <meta property="og:image" content="${origin}/assets/logo-transparent.png">
  <link rel="icon" type="image/png" href="../assets/logo-192.png">
  <link rel="stylesheet" href="../styles.css">
  <link rel="stylesheet" href="../brand-theme.css">
  <link rel="stylesheet" href="../blog-contact.css?v=3">
  <link rel="stylesheet" href="../appearance.css?v=12">
  <link rel="stylesheet" href="../layout-refinements.css?v=24">
  <link rel="stylesheet" href="../wycena.css?v=15">
  <link rel="stylesheet" href="../typography.css?v=5">
  <script src="../app.js?v=12" defer></script>
  <script src="../wycena.js?v=13" defer></script>
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>
</head>
<body class="pricing-page">
  <a href="#main" class="skip-link">Przejdź do treści</a>
${header}
  <main id="main" class="pricing-main">
    <nav class="article-breadcrumb" aria-label="Ścieżka strony"><a href="../index.html">Strona główna</a><span aria-hidden="true">/</span><span aria-current="page">Cennik</span></nav>
    <section class="pricing-intro" aria-labelledby="pricingTitle">
      <p class="eyebrow">Cennik · Bielsko-Biała i okolice</p>
      <h1 id="pricingTitle">Cennik malowania i gładzi — cena za m²</h1>
      <p class="pricing-answer"><strong>Malowanie ścian i sufitów kosztuje u nas ${r(m.prywatny)}, a gładź z malowaniem na gotowo ${r(g.gipsowy.zMalowaniem)}</strong> — netto, zawsze z materiałem. Odpowiedz na kilka pytań w kalkulatorze i od razu zobacz orientacyjną cenę dla swojego mieszkania.</p>
      <p class="svc-updated">Stawki aktualne: <time datetime="${UPDATED}">${UPDATED_LABEL}</time></p>
    </section>
    <section class="calc-section" aria-label="Kalkulator wyceny">
      <div class="calc-shell" id="kalkulator">
        <noscript><p>Kalkulator wymaga włączonego JavaScriptu. Zadzwoń: <a href="tel:+48726747602">726 747 602</a> lub napisz: <a href="mailto:kontakt@malowaniebielsko.pl">kontakt@malowaniebielsko.pl</a>.</p></noscript>
      </div>
      <script id="stawki" type="application/json">${ratesJson}</script>
    </section>
    <section class="price-table-wrap" aria-labelledby="priceTableTitle">
      <h2 id="priceTableTitle">Cennik orientacyjny (netto)</h2>
      <p>Ceny za m² powierzchni ścian i sufitów, z materiałami. Ostateczna kwota zależy od stanu ścian, metrażu i dostępu — podajemy ją po bezpłatnych oględzinach. Minimalna wartość zlecenia: ${R.minimalneZlecenie} zł netto.</p>
      <table class="price-table">
        <thead><tr><th scope="col">Usługa</th><th scope="col">Cena netto</th></tr></thead>
        <tbody>
${rows.map(([n, p]) => `          <tr><th scope="row">${esc(n)}</th><td>${esc(p)}</td></tr>`).join('\n')}
        </tbody>
      </table>
      <p class="wz-note">${esc(R.vatInfo)}</p>
    </section>
    <section class="price-table-wrap" aria-labelledby="examplesTitle">
      <h2 id="examplesTitle">Ile kosztuje malowanie mieszkania? Przykłady</h2>
      <p>Do wyceny liczy się powierzchnia ścian i sufitów, nie podłogi — zwykle jest jej ok. 3,4 razy więcej niż metrażu mieszkania (pokój 20 m² to ok. 65 m², mieszkanie 50 m² — ok. 170 m²). Kwoty netto z materiałem, w stanie pustym; przy meblach doliczamy ok. 15% za okrywanie i przestawianie.</p>
      <table class="price-table price-table--examples">
        <thead><tr><th scope="col">Metraż</th><th scope="col">Malowanie</th><th scope="col">Gładź + malowanie</th></tr></thead>
        <tbody>
${exampleRows.map(([n, a, b]) => `          <tr><th scope="row">${esc(n)}</th><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('\n')}
        </tbody>
      </table>
      <p class="wz-note">Przykłady dla tynku gipsowego. Na tynku cementowo-wapiennym i starych farbach gładź kosztuje ${r(g.stare.zMalowaniem)}. Przy małych zleceniach obowiązuje minimum ${R.minimalneZlecenie} zł netto.</p>
    </section>
    <section class="price-faq" aria-labelledby="priceFaqTitle">
      <h2 id="priceFaqTitle">Najczęstsze pytania o ceny</h2>
${faq.map(([q, a]) => `      <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
    </section>
  </main>
${footer}
${menu}
</body>
</html>`;
await mkdir(resolve(root, 'dist/cennik'), { recursive: true });
await writeFile(resolve(root, 'dist/cennik/index.html'), html, 'utf8');
console.log('Wygenerowano stronę Cennik z kalkulatorem wyceny.');
