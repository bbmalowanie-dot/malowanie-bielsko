import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Podstrony lokalne: /obszar-dzialania/ (lista miejscowości) i /obszar-dzialania/<slug>/.
// Treść w content/locations.json. Uruchom po generate-services.mjs, a potem generate-blog.mjs (sitemapa).
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { pages, further } = JSON.parse(await readFile(resolve(root, 'content/locations.json'), 'utf8'));
const rates = JSON.parse(await readFile(resolve(root, 'content/stawki.json'), 'utf8'));
const home = await readFile(resolve(root, 'dist/index.html'), 'utf8');
const origin = 'https://malowaniebielsko.pl';
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const zl = n => n.toLocaleString('pl-PL');
const price = {
  malowanie: zl(rates.malowanie.prywatny[0]),
  gladz: zl(rates.gladzie.podloza.gipsowy.sama[0]),
  gladzMal: zl(rates.gladzie.podloza.gipsowy.zMalowaniem[0]),
  sufit: zl(rates.sufityGK.poziomy.jeden.stawka[0]),
  zabudowa: zl(rates.zabudowyGK.stawka[0]),
  tapeta: zl(rates.tapetowanie.stawka[0])
};
const UPDATED = '2026-12-10';
// Usługi na stronach miejscowości — opis oferty, bez twierdzeń o konkretnych zleceniach w danym miejscu
const OFFER = [
  ['malowanie', 'Malowanie domów i mieszkań', `od ${price.malowanie} zł/m²`, 'Ściany i sufity natryskowo albo wałkiem, zawsze z gruntowaniem, zabezpieczeniem mebli i podłóg oraz sprzątaniem po pracy.'],
  ['gladzie', 'Gładzie i szpachlowanie', `od ${price.gladz} zł/m²`, `Wyrównanie ścian i sufitów gładzią gipsową lub polimerową w standardzie Q1–Q4. Z malowaniem na gotowo od ${price.gladzMal} zł/m².`],
  ['sufity-zabudowy-gk', 'Sufity podwieszane i zabudowy G-K', `od ${price.sufit} zł/m²`, `Sufity jedno- i wielopoziomowe, wnęki na LED i karnisze, ścianki działowe z wełną (od ${price.zabudowa} zł/m²).`],
  ['sciany-dekoracyjne', 'Ściany dekoracyjne', 'wycena indywidualna', 'Beton architektoniczny, efekt marmuru i faktury dekoracyjne na ścianę w salonie, sypialni czy przedpokoju.'],
  ['renowacja-drewna', 'Renowacja drewna', 'wycena indywidualna', 'Odnowienie drzwi, okien, boazerii, schodów i balustrad: szlifowanie, naprawa ubytków, lakier albo olej.'],
  ['prace-wykonczeniowe', 'Prace wykończeniowe', `tapetowanie od ${price.tapeta} zł/m²`, 'Tapetowanie, listwy, naprawa pęknięć i drobne poprawki — wszystko, co zostaje do zrobienia przed wprowadzeniem.']
];

const chrome = prefix => {
  const rel = html => html.replaceAll('href="#', `href="${prefix}index.html#`)
    .replaceAll('src="assets/', `src="${prefix}assets/`)
    .replaceAll('href="cennik/', `href="${prefix}cennik/`);
  return {
    header: rel(home.match(/  <header[\s\S]*?<\/header>/)[0]),
    menu: rel(home.match(/  <dialog class="menu-dialog"[\s\S]*?<\/dialog>/)[0]),
    footer: rel(home.match(/  <footer class="site-footer"[\s\S]*?<\/footer>/)[0])
  };
};
const phoneIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3h3l1.6 4.2-2.1 1.4a11 11 0 0 0 6.3 6.3l1.4-2.1L21 14.4v3A2.6 2.6 0 0 1 18.4 20 15.4 15.4 0 0 1 4 5.6 2.6 2.6 0 0 1 6.6 3Z"/></svg>';
const ctas = p => `<div class="svc-ctas">
        <a class="svc-cta svc-cta-primary" href="tel:+48726747602">${phoneIcon}Zadzwoń: 726 747 602</a>
        <a class="svc-cta" href="${p}cennik/#kalkulator">Policz cenę online</a>
        <a class="svc-cta svc-cta-ghost" href="${p}index.html#oddzwonimy">Zamów oddzwonienie</a>
      </div>`;
const aside = (p, subject) => `<aside class="service-aside" aria-label="Bezpłatna wycena">
        <div class="service-estimate">
          <p class="eyebrow">Bezpłatna wycena</p>
          <h2>Zadzwoń albo wyślij zdjęcia.</h2>
          <p>Powiedz, co i gdzie trzeba zrobić. Orientacyjną cenę podamy od razu, a dokładny kosztorys dostaniesz na piśmie.</p>
          <a class="estimate-phone" href="tel:+48726747602"><span>Zadzwoń</span><strong>726 747 602</strong></a>
          <a class="estimate-sms" href="sms:+48726747602">Wyślij SMS ze zdjęciem</a>
          <a class="estimate-email" href="mailto:kontakt@malowaniebielsko.pl?subject=${encodeURIComponent(subject)}"><span>Napisz lub prześlij projekt</span><strong>kontakt@malowaniebielsko.pl</strong></a>
          <ul class="estimate-trust"><li><span aria-hidden="true">★</span> 5,0 w opiniach Google</li><li>Ceny z materiałem</li><li>Kosztorys na piśmie</li></ul>
        </div>
      </aside>`;
const shell = ({ p, path, title, description, schema, body }) => {
  const { header, menu, footer } = chrome(p);
  return `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#e3f0ef">
  <meta name="color-scheme" content="light dark">
  <script src="${p}appearance.js?v=9"></script>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${origin}${path}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${origin}${path}">
  <meta property="og:locale" content="pl_PL">
  <title>${esc(title)}</title>
  <link rel="icon" type="image/png" href="${p}assets/logo-192.png">
  <link rel="stylesheet" href="${p}styles.css">
  <link rel="stylesheet" href="${p}service-pages.css?v=6">
  <link rel="stylesheet" href="${p}brand-theme.css">
  <link rel="stylesheet" href="${p}blog-contact.css?v=3">
  <link rel="stylesheet" href="${p}appearance.css?v=9">
  <link rel="stylesheet" href="${p}layout-refinements.css?v=24">
  <link rel="stylesheet" href="${p}typography.css?v=5">
  <script src="${p}app.js?v=9" defer></script>
  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
</head>
<body class="service-page location-page">
  <a href="#main" class="skip-link">Przejdź do treści</a>
${header}

  <main id="main" class="service-main">
${body}
  </main>

${footer}
${menu}
</body>
</html>
`;
};
const bySlug = Object.fromEntries(pages.map(page => [page.slug, page]));
const short = page => page.short || page.name;
const DEFAULT_PHOTOS = [
  ['mieszkanie-pekniety-sufit-przed', 540, 'Przed: popękany sufit w mieszkaniu'],
  ['mieszkanie-gladzie-malowanie-po', 540, 'Po: gładzie i malowanie na gotowo'],
  ['poddasze-kamienica-gladzie-malowanie', 540, 'Poddasze po gładziach i malowaniu'],
  ['loft-wysokie-sciany-malowanie', 540, 'Wysokie ściany po malowaniu']
];
const breadcrumbSchema = items => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + path })) });

for (const page of pages) {
  const p = '../../';
  const path = `/obszar-dzialania/${page.slug}/`;
  const faq = [
    [`Ile kosztuje malowanie ${page.loc}?`, `W mieszkaniach i domach od ${price.malowanie} zł/m² netto ścian i sufitów — z farbą, gruntem, zabezpieczeniem i sprzątaniem. Ceny ${page.loc} są takie same jak w Bielsku-Białej. Orientacyjną kwotę policzysz w kalkulatorze online.`],
    [`Ile kosztują gładzie ${page.loc}?`, `Na tynku gipsowym sama gładź od ${price.gladz} zł/m² netto, a gładź z malowaniem na gotowo od ${price.gladzMal} zł/m². Cena zależy od podłoża i stanu ścian — dokładny kosztorys dostaniesz na piśmie po oględzinach.`],
    ...page.faq,
    [`Czy malujecie domy i mieszkania ${page.loc}?`, `Tak. ${page.loc[0].toUpperCase() + page.loc.slice(1)} i okolicy malujemy domy jednorodzinne, mieszkania, poddasza, klatki schodowe i garaże, robimy gładzie gipsowe i polimerowe, sufity podwieszane i zabudowy G-K oraz ściany dekoracyjne i renowację drewna.`],
    [`Jak szybko możecie przyjechać na wycenę ${page.loc}?`, `Oględziny umawiamy zwykle w ciągu kilku dni. Orientacyjną cenę możemy podać wcześniej — na podstawie zdjęć wysłanych SMS-em lub e-mailem albo z kalkulatora online.`]
  ];
  const photos = page.photos || DEFAULT_PHOTOS;
  const galleryTitle = page.localPhotos ? `Nasze realizacje ${page.loc}` : 'Przykładowe realizacje malowania i gładzi';
  const near = (page.near || []).map(slug => slug === 'bielsko'
    ? `<a href="${p}index.html">Bielsko-Biała</a>`
    : bySlug[slug] ? `<a href="../${slug}/">${esc(short(bySlug[slug]))}</a>` : '').join('');
  const villages = page.villages.length > 1
    ? `<ul class="service-highlights loc-villages" aria-label="Miejscowości">${page.villages.map(v => `<li>${esc(v)}</li>`).join('')}</ul>`
    : '';
  const title = `Malowanie i gładzie ${short(page)} — cena od ${price.malowanie} zł/m² | Malowanie Bielsko`;
  const description = `Malowanie mieszkań i domów oraz gładzie ${page.loc}: od ${price.malowanie} zł/m² z materiałem. Bezpłatna wycena, 8 lat doświadczenia. Tel. 726 747 602.`;
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Service', name: `Malowanie i gładzie ${page.loc}`, serviceType: 'Malowanie i gładzie', url: origin + path,
      provider: { '@id': `${origin}/#firma` },
      areaServed: page.villages.map(name => ({ '@type': 'Place', name })) },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    breadcrumbSchema([['Strona główna', '/'], ['Obszar działania', '/obszar-dzialania/'], [page.name, path]]),
    { '@type': 'WebPage', '@id': origin + path, name: `Malowanie i gładzie ${page.name}`, inLanguage: 'pl-PL', dateModified: UPDATED,
      isPartOf: { '@id': `${origin}/#witryna` }, about: { '@id': `${origin}/#firma` } }
  ] };
  const body = `    <nav class="service-breadcrumb" aria-label="Ścieżka strony"><a href="${p}index.html">Strona główna</a><span aria-hidden="true">/</span><a href="../">Obszar działania</a><span aria-hidden="true">/</span><span aria-current="page">${esc(page.name)}</span></nav>
    <section class="service-intro" aria-labelledby="locTitle">
      <p class="eyebrow">Malowanie domów i mieszkań · gładzie</p>
      <h1 id="locTitle">Malowanie i gładzie ${esc(page.name)}</h1>
      <p class="service-lead">${esc(page.lead)}</p>
      <ul class="service-highlights" aria-label="Najważniejsze informacje"><li>Bezpłatna wycena</li><li>Ceny z materiałem</li><li>8 lat, 300+ realizacji</li><li>5,0 w opiniach Google</li></ul>
      <p class="svc-intro-links"><a href="#realizacjeUslugi">Zobacz realizacje</a><a href="${p}cennik/#kalkulator">Policz cenę w kalkulatorze</a></p>
    </section>
    <div class="service-detail-layout">
      <div class="service-content">
        <section class="svc-block" aria-labelledby="offerTitle">
          <h2 id="offerTitle">Usługi ${esc(page.loc)} — co dla Ciebie zrobimy</h2>
          <div class="loc-offer">
${OFFER.map(([slug, name, from, text]) => `            <article><h3>${esc(name)}</h3><p class="loc-price">${esc(from)}</p><p>${esc(text)}</p><a class="text-link" href="${p}uslugi/${slug}/">Więcej<span class="sr-only">: ${esc(name)}</span></a></article>`).join('\n')}
          </div>
          <p class="svc-pricing-note">Ceny netto, z materiałem. ${esc(page.loc[0].toUpperCase() + page.loc.slice(1))} obowiązują te same stawki co w Bielsku-Białej.</p>
        </section>
        <section class="svc-block" aria-labelledby="localTitle">
          <h2 id="localTitle">Domy i mieszkania ${esc(page.loc)} — na co zwracamy uwagę</h2>
          <p class="loc-context">${esc(page.context)}</p>
        </section>
        <section class="svc-block" aria-labelledby="areaTitle">
          <h2 id="areaTitle">Gdzie dojeżdżamy</h2>
          <p class="loc-context">${page.villages.length > 1 ? `Pracujemy we wszystkich miejscowościach z listy poniżej.` : `Pracujemy w całej miejscowości.`} Wycenę możemy zrobić na miejscu albo na podstawie zdjęć.</p>
          ${villages}
          <p class="loc-near"><span>W okolicy pracujemy też:</span>${near}<a href="../">Wszystkie miejscowości</a></p>
        </section>
        <section class="svc-block" aria-labelledby="stepsTitle">
          <h2 id="stepsTitle">Jak wygląda wycena</h2>
          <ol class="svc-steps">
            <li><h3>Zdjęcia albo kalkulator</h3><p>Wyślij kilka zdjęć ścian i metraż albo policz orientacyjną cenę w kalkulatorze online.</p></li>
            <li><h3>Oględziny ${esc(page.loc)}</h3><p>Przyjeżdżamy, sprawdzamy podłoże, mierzymy i doradzamy, co jest naprawdę potrzebne.</p></li>
            <li><h3>Kosztorys i termin na piśmie</h3><p>Dostajesz dokładną cenę z materiałem i termin, którego się trzymamy.</p></li>
          </ol>
        </section>
        <section class="svc-block" aria-labelledby="faqTitle">
          <h2 id="faqTitle">Najczęstsze pytania</h2>
          <div class="svc-faq">${faq.map(([q, a], i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
        </section>
      </div>
      ${aside(p, `Wycena: ${short(page)}`)}
    </div>
    <section class="service-gallery" id="realizacjeUslugi" aria-labelledby="galleryTitle">
      <h2 id="galleryTitle">${esc(galleryTitle)}</h2>
      <ul>${photos.map(([file, w, alt]) => `<li><figure><img src="${p}assets/realizacje/${file}-m.jpg" width="${w}" height="${w === 720 ? 540 : 720}" loading="lazy" alt="${esc(alt)}"><figcaption>${esc(alt)}</figcaption></figure></li>`).join('')}</ul>
      <a class="text-link" href="${p}index.html#realizacje">Zobacz więcej realizacji przed i po</a>
    </section>
    <section class="svc-final" aria-labelledby="finalTitle">
      <h2 id="finalTitle">Malowanie i gładzie ${esc(page.loc)} — umów bezpłatną wycenę</h2>
      <p>Zadzwoń, wyślij zdjęcia albo policz cenę online. Formę kontaktu wybierasz Ty.</p>
      ${ctas(p)}
    </section>
    <nav class="other-services" aria-labelledby="otherLocTitle">
      <h2 id="otherLocTitle">Inne miejscowości w okolicy</h2>
      <div>${pages.filter(o => o.slug !== page.slug && o.ring === page.ring).map(o => `<a href="../${o.slug}/">${esc(short(o))}</a>`).join('')}</div>
      <a class="return-services text-link" href="../">Cały obszar działania</a>
    </nav>`;
  const dir = resolve(root, 'dist/obszar-dzialania', page.slug);
  await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, 'index.html'), shell({ p, path, title, description, schema, body }), 'utf8');
}

// Strona zbiorcza
{
  const p = '../';
  const path = '/obszar-dzialania/';
  const card = pg => `        <li><a href="${pg.slug}/"><strong>${esc(short(pg))}</strong><span>${esc(pg.villages.length > 1 ? pg.villages.slice(0, 4).join(', ') + (pg.villages.length > 4 ? '…' : '') : 'cała miejscowość')}</span></a></li>`;
  const allPlaces =['Bielsko-Biała', ...pages.flatMap(pg => pg.villages), ...further.flatMap(f => f.places)];
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Service', name: 'Malowanie i gładzie — Bielsko-Biała i okolice', serviceType: 'Malowanie i gładzie', url: origin + path,
      provider: { '@id': `${origin}/#firma` }, areaServed: allPlaces.map(name => ({ '@type': 'Place', name })) },
    breadcrumbSchema([['Strona główna', '/'], ['Obszar działania', path]])
  ] };
  const body = `    <nav class="service-breadcrumb" aria-label="Ścieżka strony"><a href="${p}index.html">Strona główna</a><span aria-hidden="true">/</span><span aria-current="page">Obszar działania</span></nav>
    <section class="service-intro" aria-labelledby="areaHubTitle">
      <p class="eyebrow">Bielsko-Biała i okolice</p>
      <h1 id="areaHubTitle">Malowanie i gładzie w okolicach Bielska-Białej</h1>
      <p class="service-lead">Mamy bazę w Bielsku-Białej i malujemy domy i mieszkania oraz robimy gładzie w całym regionie — od Czechowic-Dziedzic i Pszczyny po Szczyrk, Żywiec, Cieszyn i Kęty. Wszędzie obowiązują te same ceny z materiałem i ta sama bezpłatna wycena.</p>
      <ul class="service-highlights" aria-label="Najważniejsze informacje"><li>Malowanie od ${price.malowanie} zł/m²</li><li>Gładzie od ${price.gladz} zł/m²</li><li>Bezpłatna wycena</li><li>8 lat, 300+ realizacji</li></ul>
    </section>
    <section class="svc-block loc-hub" aria-labelledby="nearTitle">
      <h2 id="nearTitle">Najbliższe miejscowości</h2>
      <ul class="loc-cards">
        <li><a href="${p}index.html"><strong>Bielsko-Biała</strong><span>wszystkie dzielnice i osiedla</span></a></li>
${pages.filter(pg => pg.ring === 1).map(card).join('\n')}
      </ul>
    </section>
    <section class="svc-block loc-hub" aria-labelledby="regionsTitle">
      <h2 id="regionsTitle">Dalsze rejony: Śląsk Cieszyński, Pszczyna, Żywiec, Kęty</h2>
      <ul class="loc-cards">
${pages.filter(pg => pg.ring === 2).map(card).join('\n')}
      </ul>
    </section>
    <section class="svc-block loc-hub" aria-labelledby="furtherTitle">
      <h2 id="furtherTitle">Dojeżdżamy też dalej</h2>
      <p class="loc-context">Malujemy i robimy gładzie także w tych miejscowościach:</p>
      <div class="loc-further">${further.map(f => `<div><h3>${esc(f.dir)}</h3><p>${esc(f.places.join(', '))}</p></div>`).join('')}</div>
      <p class="loc-context">Nie widzisz swojej miejscowości? Zadzwoń — jeśli to w zasięgu, chętnie przyjedziemy.</p>
    </section>
    <section class="svc-final" aria-labelledby="finalTitle">
      <h2 id="finalTitle">Umów bezpłatną wycenę w swojej miejscowości</h2>
      <p>Zadzwoń, wyślij zdjęcia albo policz cenę online. Formę kontaktu wybierasz Ty.</p>
      ${ctas(p)}
    </section>
    <div class="loc-hub-gap"></div>`;
  const title = 'Malowanie i gładzie — okolice Bielska-Białej | Malowanie Bielsko';
  const description = `Malowanie i gładzie w Bielsku-Białej i okolicach: Jaworze, Kozy, Czechowice-Dziedzice, Szczyrk, Wilkowice, Jasienica i dalej. Od ${price.malowanie} zł/m², bezpłatna wycena.`;
  await mkdir(resolve(root, 'dist/obszar-dzialania'), { recursive: true });
  await writeFile(resolve(root, 'dist/obszar-dzialania/index.html'), shell({ p, path, title, description, schema, body }), 'utf8');
}
console.log(`Wygenerowano ${pages.length} podstron lokalnych i stronę obszaru działania.`);
