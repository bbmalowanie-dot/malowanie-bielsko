// Panel wycen dla właściciela: /panel/ (bez indeksowania, chroniony hasłem PANEL_HASLO w Workerze).
// Stawki podpowiadane w panelu pochodzą z content/stawki.json — po zmianie stawek uruchom ten skrypt.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const R = JSON.parse(await readFile(resolve(root, 'content/stawki.json'), 'utf8'));
const g = R.gladzie.podloza;
const low = s => s[0].toLowerCase() + s.slice(1);
const catalog = [
  { id: 'mal', name: 'Malowanie na biało (2 warstwy)', unit: 'm²', range: R.malowanie.prywatny },
  { id: 'malk', name: 'Malowanie w kolorze (2 warstwy)', unit: 'm²', range: R.malowanie.prywatny.map(v => Math.round(v * R.malowanie.kolory.kilka.mnoznik)) },
  ...Object.entries(g).filter(([k]) => k !== 'nie_wiem').map(([k, v]) => ({ id: 'glm_' + k, name: `Gładź + malowanie — ${low(v.nazwa)}`, unit: 'm²', range: v.zMalowaniem })),
  ...Object.entries(g).filter(([k]) => k !== 'nie_wiem').map(([k, v]) => ({ id: 'gl_' + k, name: `Sama gładź — ${low(v.nazwa)}`, unit: 'm²', range: v.sama })),
  ...Object.entries(R.sufityGK.poziomy).map(([k, v]) => ({ id: 'sgk_' + k, name: `Sufit G-K — ${low(v.nazwa)}`, unit: 'm²', range: v.stawka })),
  { id: 'led', name: R.sufityGK.wnekaLED.nazwa, unit: 'mb', range: R.sufityGK.wnekaLED.stawka },
  { id: 'karnisz', name: R.sufityGK.wnekaKarnisz.nazwa, unit: 'mb', range: R.sufityGK.wnekaKarnisz.stawka },
  { id: 'tasma', name: R.sufityGK.zbrojenieTasma.nazwa, unit: 'm²', range: R.sufityGK.zbrojenieTasma.stawka },
  { id: 'zab', name: 'Ścianka działowa / zabudowa G-K', unit: 'm²', range: R.zabudowyGK.stawka },
  { id: 'tap', name: 'Tapetowanie (tapeta klienta)', unit: 'm²', range: R.tapetowanie.stawka },
  { id: 'inna', name: '', unit: 'm²', range: null }
];
const K = JSON.parse(await readFile(resolve(root, 'content/koszty.json'), 'utf8'));
delete K._opis; delete K._zuzycie;
const data = JSON.stringify({ catalog, minimum: R.minimalneZlecenie, koszty: K }).replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0b3542">
<title>Panel wycen — Malowanie Bielsko</title>
<link rel="icon" href="../assets/logo-192.png">
<link rel="apple-touch-icon" href="../assets/logo-192.png">
<link rel="stylesheet" href="panel.css?v=3">
</head>
<body>
<header class="pn-top">
  <img src="../assets/logo-192.png" alt="" width="36" height="36">
  <strong>Panel wycen</strong>
  <button type="button" class="pn-link" id="pn-history-btn" hidden>Wysłane</button>
  <button type="button" class="pn-link" id="pn-new" hidden>Nowa</button>
</header>

<main id="pn-login" class="pn-wrap" hidden>
  <form class="pn-card" id="pn-login-form">
    <h1>Zaloguj się</h1>
    <label>Hasło do panelu<input type="password" id="pn-pass" autocomplete="current-password" required></label>
    <p class="pn-error" id="pn-login-error" role="alert"></p>
    <button class="pn-btn" type="submit">Wejdź</button>
    <p class="pn-hint">Hasło zapamięta się na tym urządzeniu.</p>
  </form>
</main>

<main id="pn-app" class="pn-wrap" hidden>
  <section class="pn-card">
    <h2>Klient</h2>
    <label>Imię i nazwisko<input id="k-imie" autocomplete="off" required></label>
    <label>E-mail<input id="k-email" type="email" inputmode="email" autocomplete="off" required></label>
    <label>Telefon<input id="k-tel" type="tel" inputmode="tel" autocomplete="off"></label>
    <label>Adres / miejscowość prac<input id="k-adres" autocomplete="off"></label>
  </section>

  <div id="pn-rooms"></div>
  <button type="button" class="pn-btn pn-btn--ghost pn-add-room" id="pn-add-room">+ Dodaj pomieszczenie</button>

  <section class="pn-card">
    <h2>Warunki</h2>
    <div class="pn-row2">
      <label>Rabat / dopłata %<input id="o-korekta" type="number" inputmode="decimal" step="1" placeholder="np. -10 lub 15"></label>
      <label>VAT<select id="o-vat"><option value="8">8% (mieszkania, domy)</option><option value="23">23%</option><option value="0">Bez VAT (tylko netto)</option></select></label>
    </div>
    <div class="pn-row2">
      <label>Termin rozpoczęcia<input id="o-termin" placeholder="np. styczeń 2027"></label>
      <label>Czas prac<input id="o-czas" placeholder="np. ok. 5 dni roboczych"></label>
    </div>
    <label>Ważność oferty (dni)<input id="o-waznosc" type="number" inputmode="numeric" value="30" min="1" max="365"></label>
    <label>Uwagi dla klienta<textarea id="o-uwagi" rows="3" placeholder="np. przesunięcie mebli po naszej stronie, kolory do ustalenia"></textarea></label>
    <label class="pn-check"><input type="checkbox" id="o-minimum" checked> Stosuj minimalne zlecenie</label>
  </section>

  <details class="pn-card pn-costs" id="pn-costs">
    <summary><span><strong>Kalkulacja dla mnie</strong><small>Klient tego nie widzi · trafia tylko do Twojej kopii</small></span><b id="c-zysk-head"></b></summary>
    <h3>Czas pracy</h3>
    <div class="pn-row3">
      <label>Osoby<input data-c="osoby" inputmode="numeric"></label>
      <label>Dni robocze<input data-c="dni" inputmode="decimal" placeholder="np. 15"></label>
      <label>Godz./dzień<input data-c="godz" inputmode="decimal"></label>
    </div>
    <h3>Dojazd</h3>
    <div class="pn-row3">
      <label>Km w 1 stronę<input data-c="km" inputmode="decimal" placeholder="np. 30"></label>
      <label>Dojazdów<input data-c="dojazdy" inputmode="numeric" placeholder="= dni"></label>
      <label>Zł za km<input data-c="zlKm" inputmode="decimal"></label>
    </div>
    <h3>Sprzęt</h3>
    <label>Amortyzacja sprzętu za dzień pracy (zł)<input data-c="sprzet" inputmode="decimal"></label>
    <h3>Materiały</h3>
    <p class="pn-hint" id="c-mat-hint"></p>
    <div id="c-mats"></div>
    <div class="pn-room-foot">
      <button type="button" class="pn-btn pn-btn--small pn-btn--ghost" id="c-mat-auto">Przelicz z metrów</button>
      <button type="button" class="pn-btn pn-btn--small pn-btn--ghost" id="c-mat-add">+ Materiał</button>
    </div>
    <h3>Inne koszty</h3>
    <div id="c-inne"></div>
    <button type="button" class="pn-btn pn-btn--small pn-btn--ghost" id="c-inne-add">+ Koszt (np. kontener, podnośnik)</button>
    <div class="pn-result" id="c-result"></div>
  </details>
</main>

<footer class="pn-bar" id="pn-bar" hidden>
  <div class="pn-bar-sum"><span>Razem netto</span><strong id="pn-total">0 zł</strong><small id="pn-total-b"></small></div>
  <button type="button" class="pn-btn" id="pn-preview">Podgląd i wysyłka</button>
</footer>

<dialog class="pn-dialog" id="pn-dialog">
  <div class="pn-dialog-head">
    <strong>Podgląd oferty</strong>
    <button type="button" class="pn-link" data-close>Zamknij</button>
  </div>
  <iframe id="pn-frame" title="Podgląd oferty"></iframe>
  <p class="pn-error" id="pn-send-error" role="alert"></p>
  <div class="pn-dialog-actions">
    <button type="button" class="pn-btn pn-btn--ghost" id="pn-print">Drukuj / PDF</button>
    <button type="button" class="pn-btn" id="pn-send">Wyślij do klienta</button>
  </div>
</dialog>

<dialog class="pn-dialog pn-dialog--list" id="pn-history">
  <div class="pn-dialog-head">
    <strong>Wysłane oferty</strong>
    <button type="button" class="pn-link" data-close>Zamknij</button>
  </div>
  <p class="pn-hint">Lista zapisana na tym urządzeniu. Kopia każdej oferty trafia też na kontakt@.</p>
  <ul id="pn-history-list"></ul>
</dialog>

<script id="pn-data" type="application/json">${data}</script>
<script src="panel.js?v=3"></script>
</body>
</html>
`;
await mkdir(resolve(root, 'dist/panel'), { recursive: true });
await writeFile(resolve(root, 'dist/panel/index.html'), html, 'utf8');
console.log('panel: dist/panel/index.html');
