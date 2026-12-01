/* Worker strony malowaniebielsko.pl (konfiguracja: /wrangler.jsonc).
   Obsługuje POST /api/wycena (formularz na stronie) i POST /api/oferta (panel wycen /panel/), pozostałe adresy oddaje plikom strony z dist/.
   1) wysyła zgłoszenie (ze zdjęciami) do właściciela (OWNER → Email Routing → prywatny Gmail),
   2) wysyła klientowi potwierdzenie z podsumowaniem wstępnej wyceny i informacjami „co dalej”.
   Wysyłka przez Resend — domena malowaniebielsko.pl zweryfikowana w Resend.
   Sekret RESEND_API_KEY: panel Cloudflare → Worker → Settings → Variables and Secrets. */

const MAX_FILES = 8;
const MAX_TOTAL = 18 * 1024 * 1024;
const PHONE = '726 747 602';
const SITE = 'https://malowaniebielsko.pl';
const REVIEWS = 'https://share.google/P3WPBpt1GnGOxd6JP';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const clean = (v, max = 500) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const oneLine = (v, max = 200) => clean(v, max).replace(/[\r\n]+/g, ' ');
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const zl = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const range = r => r[0] === r[1] ? `${zl(r[0])} zł` : `${zl(r[0])} – ${zl(r[1])} zł`;
const isEmail = v => /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(v);
const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

/* Wycena z przeglądarki — przyjmujemy tylko liczby i krótkie nazwy pozycji. */
function parseQuote(raw) {
  try {
    const q = JSON.parse(String(raw || ''));
    const pair = a => Array.isArray(a) && a.length === 2 && a.every(n => Number.isFinite(n) && n >= 0 && n < 1e8) ? a : null;
    const lines = (Array.isArray(q.lines) ? q.lines : []).slice(0, 20).map(l => ({ name: oneLine(l.name, 120), qty: Number(l.qty) || 0, unit: oneLine(l.unit, 4), sum: pair(l.sum) })).filter(l => l.name && l.sum);
    const total = pair(q.total);
    if (!lines.length || !total) return null;
    return { lines, total, minimum: !!q.minimum, notes: (q.notes || []).slice(0, 5).map(n => oneLine(n, 240)), individual: (q.individual || []).slice(0, 6).map(n => oneLine(n, 60)) };
  } catch { return null; }
}

async function send(env, payload) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

function clientEmail({ imie, rodzaj, kiedy, quote, individual }) {
  const first = esc(imie.split(' ')[0]);
  const call = rodzaj === 'telefon'
    ? `Dziękujemy za prośbę o kontakt. Zadzwonimy do Ciebie ${kiedy && kiedy !== 'Jak najszybciej' ? `<strong>${esc(kiedy.toLowerCase())}</strong>` : '<strong>najszybciej, jak to możliwe</strong>'}.`
    : 'Dziękujemy za przesłanie zgłoszenia. Przejrzymy zdjęcia i zadzwonimy z wyceną — zwykle tego samego lub następnego dnia roboczego.';
  const rows = quote ? quote.lines.map(l => `<tr><td style="padding:8px 0;border-bottom:1px solid #d5e6e8">${esc(l.name)}<br><span style="color:#5b7680;font-size:13px">${zl(l.qty)} ${esc(l.unit)}</span></td><td style="padding:8px 0;border-bottom:1px solid #d5e6e8;text-align:right;white-space:nowrap;font-weight:600">${range(l.sum)}</td></tr>`).join('') : '';
  const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#e3f0ef;font-family:Arial,Helvetica,sans-serif;color:#0b3542">
<div style="max-width:600px;margin:0 auto;padding:28px 18px">
<p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#467f87;margin:0 0 6px">Malowanie Bielsko · Bielsko-Biała i okolice</p>
<h1 style="font-size:26px;font-weight:400;margin:0 0 18px">Dzień dobry, ${first}!</h1>
<p style="font-size:16px;line-height:1.6;margin:0 0 22px">${call}</p>
${quote ? `<div style="background:#fafcfb;border:1px solid #9fc6cb;border-radius:12px;padding:20px">
<p style="font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#467f87;margin:0">Twoja wstępna wycena (netto, z materiałami)</p>
<p style="font-size:30px;font-weight:600;margin:6px 0 14px">${range(quote.total)}</p>
<table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px">${rows}</table>
${quote.individual.length ? `<p style="font-size:14px;margin:12px 0 0">Wycenimy indywidualnie: ${esc(quote.individual.join(', '))}.</p>` : ''}
${quote.notes.map(n => `<p style="font-size:13px;color:#405e69;margin:10px 0 0">${esc(n)}</p>`).join('')}
<p style="font-size:13px;color:#405e69;margin:10px 0 0">To cena orientacyjna. Ostateczną kwotę podamy po bezpłatnych oględzinach. Do cen netto doliczamy VAT — dla mieszkań i domów najczęściej 8%, w pozostałych przypadkach 23%.</p>
</div>` : individual.length ? `<p style="font-size:15px">Prace do wyceny: ${esc(individual.join(', '))}.</p>` : ''}
<h2 style="font-size:20px;font-weight:400;margin:28px 0 10px">Co dalej?</h2>
<ol style="font-size:15px;line-height:1.7;padding-left:20px;margin:0">
<li><strong>Rozmowa</strong> — ustalimy zakres prac i Twoje oczekiwania.</li>
<li><strong>Bezpłatne oględziny</strong> — sprawdzimy podłoże i dokładnie zmierzymy powierzchnie.</li>
<li><strong>Kosztorys na piśmie</strong> — z podziałem na etapy, bez ukrytych kosztów.</li>
<li><strong>Termin</strong> — ustalamy daty wejścia i odbioru prac. Materiały kupujemy i dowozimy my.</li>
</ol>
<h2 style="font-size:20px;font-weight:400;margin:28px 0 10px">Przed rozmową warto przygotować</h2>
<ul style="font-size:15px;line-height:1.7;padding-left:20px;margin:0">
<li>zdjęcia pomieszczeń (najlepiej w dziennym świetle),</li>
<li>metraż lub rzut mieszkania,</li>
<li>planowany termin i ewentualny projekt lub kolory.</li>
</ul>
<div style="margin:28px 0;padding:18px;background:#0b3542;border-radius:12px;color:#e5f3f3">
<p style="margin:0 0 6px;font-size:14px;color:#a7d6da">Masz pytanie? Zadzwoń lub odpowiedz na tego maila.</p>
<p style="margin:0;font-size:24px"><a href="tel:+48726747602" style="color:#e5f3f3;text-decoration:none">${PHONE}</a></p>
</div>
<p style="font-size:14px;line-height:1.6;margin:0">Zobacz <a href="${REVIEWS}" style="color:#0b3542">opinie naszych klientów w Google (5,0 ★)</a> oraz <a href="${SITE}/blog/" style="color:#0b3542">poradniki przed remontem</a>.</p>
<p style="font-size:12px;color:#5b7680;line-height:1.5;margin:24px 0 0">Otrzymujesz tę wiadomość, bo zostawiłeś(-aś) dane w formularzu na malowaniebielsko.pl. Jeśli to pomyłka, odpowiedz na tego maila — usuniemy Twoje dane.</p>
</div></body></html>`;
  const text = [`Dzień dobry, ${imie.split(' ')[0]}!`, '', call.replace(/<[^>]+>/g, ''), '',
    ...(quote ? ['Twoja wstępna wycena (netto, z materiałami): ' + range(quote.total), ...quote.lines.map(l => `- ${l.name}: ${zl(l.qty)} ${l.unit} → ${range(l.sum)}`), 'To cena orientacyjna. Ostateczną kwotę podamy po bezpłatnych oględzinach.', ''] : []),
    'Co dalej: rozmowa → bezpłatne oględziny → kosztorys na piśmie → termin prac.', '', `Telefon: ${PHONE}`, SITE].join('\n');
  return { html, text };
}

/* ---------- Panel wycen właściciela (/panel/ → POST /api/oferta) ----------
   Hasło: sekret PANEL_HASLO (Cloudflare → Worker → Settings → Variables and Secrets).
   Kwoty liczymy tutaj od nowa z ilości i stawek — przeglądarka podaje tylko dane wejściowe. */
const MINIMUM = 1500;
const sha = async v => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(v))));
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const zlote = n => zl(n) + ' zł';
const qtyFmt = n => String(Math.round(n * 100) / 100).replace('.', ',');

function parseOffer(o) {
  if (!o || typeof o !== 'object') return null;
  const n = (v, max) => { const x = Number(v); return Number.isFinite(x) && x >= 0 && x <= max ? x : 0; };
  const k = o.klient || {};
  const rooms = (Array.isArray(o.rooms) ? o.rooms : []).slice(0, 30).map(r => ({
    name: oneLine(r.name, 60) || 'Pomieszczenie',
    lines: (Array.isArray(r.lines) ? r.lines : []).slice(0, 40).map(l => ({ name: oneLine(l.name, 120), qty: n(l.qty, 100000), unit: ['m²', 'mb', 'szt.', 'kpl.'].includes(l.unit) ? l.unit : 'm²', rate: n(l.rate, 100000) }))
      .filter(l => l.name && l.qty > 0).map(l => ({ ...l, sum: Math.round(l.qty * l.rate * 100) / 100 }))
  })).filter(r => r.lines.length);
  if (!rooms.length) return null;
  const korekta = Math.max(-50, Math.min(100, Number(o.korekta) || 0));
  const base = rooms.reduce((a, r) => a + r.lines.reduce((b, l) => b + l.sum, 0), 0);
  let netto = Math.round(base * (1 + korekta / 100));
  const minimum = !!o.minimum && netto > 0 && netto < MINIMUM;
  if (minimum) netto = MINIMUM;
  const vat = [0, 8, 23].includes(Number(o.vat)) ? Number(o.vat) : 8;
  return {
    klient: { imie: oneLine(k.imie, 80), email: oneLine(k.email, 120), tel: oneLine(k.tel, 30), adres: oneLine(k.adres, 140) },
    rooms, base, korekta, netto, minimum, vat, vatKwota: Math.round(netto * vat / 100), brutto: Math.round(netto * (1 + vat / 100)),
    termin: oneLine(o.termin, 80), czas: oneLine(o.czas, 80), waznosc: Math.round(n(o.waznosc, 365)) || 30, uwagi: clean(o.uwagi, 1500)
  };
}

function offerEmail(q, nr, date) {
  const first = q.klient.imie ? esc(q.klient.imie.split(' ')[0]) : '';
  const td = 'padding:8px 0;border-bottom:1px solid #d5e6e8;vertical-align:top';
  const roomsHtml = q.rooms.map(r => `<tr><td colspan="2" style="padding:16px 0 4px;font-size:16px;font-weight:600;border-bottom:2px solid #9fc6cb">${esc(r.name)}</td></tr>` +
    r.lines.map(l => `<tr><td style="${td}">${esc(l.name)}<br><span style="color:#5b7680;font-size:13px">${qtyFmt(l.qty)} ${esc(l.unit)} × ${qtyFmt(l.rate)} zł</span></td><td style="${td};text-align:right;white-space:nowrap;font-weight:600">${zlote(l.sum)}</td></tr>`).join('')).join('');
  const row = (label, value, strong) => `<tr><td style="padding:6px 0;${strong ? 'font-size:18px;font-weight:600' : 'color:#405e69'}">${label}</td><td style="padding:6px 0;text-align:right;white-space:nowrap;${strong ? 'font-size:18px;font-weight:600' : ''}">${value}</td></tr>`;
  const sums = [
    q.korekta || q.minimum ? row('Suma pozycji', zlote(q.base)) : '',
    q.korekta ? row(q.korekta < 0 ? `Rabat ${Math.abs(q.korekta)}%` : `Dopłata ${q.korekta}%`, (q.korekta < 0 ? '− ' : '+ ') + zlote(Math.abs(Math.round(q.base * q.korekta / 100)))) : '',
    q.minimum ? row('Minimalna wartość zlecenia', zlote(MINIMUM)) : '',
    row(q.vat ? 'Razem netto' : 'Razem (netto)', zlote(q.netto), !q.vat),
    q.vat ? row(`VAT ${q.vat}%`, zlote(q.vatKwota)) + row('Razem brutto', zlote(q.brutto), true) : ''
  ].join('');
  const facts = [
    q.klient.adres && ['Miejsce prac', q.klient.adres],
    q.termin && ['Termin rozpoczęcia', q.termin],
    q.czas && ['Czas prac', q.czas],
    ['Oferta ważna', `${q.waznosc} dni`]
  ].filter(Boolean).map(([a, b]) => `<tr><td style="padding:4px 12px 4px 0;color:#405e69;white-space:nowrap;vertical-align:top">${a}</td><td style="padding:4px 0">${esc(b)}</td></tr>`).join('');
  const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Oferta ${esc(nr)} — Malowanie Bielsko</title>
<style>@media print{body{background:#fff!important}.np{display:none!important}}@page{margin:14mm}</style></head><body style="margin:0;background:#e3f0ef;font-family:Arial,Helvetica,sans-serif;color:#0b3542">
<div style="max-width:640px;margin:0 auto;padding:24px 16px">
<!--OWNER-->
<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 18px"><tr>
<td style="width:56px;padding-right:12px"><img src="${SITE}/assets/logo-192.png" width="48" height="48" alt="Malowanie Bielsko" style="display:block;border-radius:8px"></td>
<td><strong style="font-size:17px">Malowanie Bielsko</strong><br><span style="font-size:13px;color:#467f87">Malowanie i gładzie · Bielsko-Biała i okolice</span></td>
<td style="text-align:right;font-size:13px;color:#405e69;white-space:nowrap">Oferta nr ${esc(nr)}<br>${esc(date)}</td></tr></table>
<h1 style="font-size:24px;font-weight:400;margin:0 0 12px">Dzień dobry${first ? ', ' + first : ''}!</h1>
<p style="font-size:16px;line-height:1.6;margin:0 0 20px">Dziękujemy za możliwość wyceny. Poniżej przesyłamy ofertę na uzgodniony zakres prac. Wszystkie ceny zawierają materiały.</p>
<div style="background:#fafcfb;border:1px solid #9fc6cb;border-radius:12px;padding:6px 18px 16px">
<table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px">${roomsHtml}</table>
<table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px;margin-top:12px">${sums}</table>
</div>
<table role="presentation" style="border-collapse:collapse;font-size:15px;margin:18px 0 0">${facts}</table>
${q.uwagi ? `<p style="font-size:15px;line-height:1.6;margin:16px 0 0;white-space:pre-line"><strong>Uwagi:</strong> ${esc(q.uwagi)}</p>` : ''}
<p style="font-size:13px;color:#405e69;line-height:1.55;margin:16px 0 0">Ilości podane na podstawie pomiaru. Rozliczenie końcowe według faktycznie wykonanych metrów, w podanych stawkach. Prace dodatkowe, nieujęte w ofercie, wyceniamy przed ich wykonaniem.</p>
<div style="margin:24px 0;padding:18px;background:#0b3542;border-radius:12px;color:#e5f3f3">
<p style="margin:0 0 6px;font-size:15px;color:#a7d6da">Aby przyjąć ofertę i zarezerwować termin, odpowiedz na tego maila lub zadzwoń:</p>
<p style="margin:0;font-size:24px"><a href="tel:+48726747602" style="color:#e5f3f3;text-decoration:none">${PHONE}</a></p>
</div>
<p style="font-size:14px;line-height:1.6;margin:0">Zobacz <a href="${REVIEWS}" style="color:#0b3542">opinie naszych klientów w Google (5,0 ★)</a> i <a href="${SITE}/" style="color:#0b3542">malowaniebielsko.pl</a>.</p>
</div></body></html>`;
  const text = [`Dzień dobry${q.klient.imie ? ', ' + q.klient.imie.split(' ')[0] : ''}!`, '', `Oferta nr ${nr} z dnia ${date} — Malowanie Bielsko. Ceny zawierają materiały.`, '',
    ...q.rooms.flatMap(r => [r.name.toUpperCase(), ...r.lines.map(l => `- ${l.name}: ${qtyFmt(l.qty)} ${l.unit} × ${qtyFmt(l.rate)} zł = ${zlote(l.sum)}`), '']),
    ...(q.korekta ? [`Suma pozycji: ${zlote(q.base)}`, `${q.korekta < 0 ? 'Rabat' : 'Dopłata'} ${Math.abs(q.korekta)}%`] : []),
    ...(q.minimum ? [`Minimalna wartość zlecenia: ${zlote(MINIMUM)}`] : []),
    `Razem netto: ${zlote(q.netto)}`, ...(q.vat ? [`VAT ${q.vat}%: ${zlote(q.vatKwota)}`, `Razem brutto: ${zlote(q.brutto)}`] : []), '',
    ...(q.klient.adres ? [`Miejsce prac: ${q.klient.adres}`] : []), ...(q.termin ? [`Termin rozpoczęcia: ${q.termin}`] : []), ...(q.czas ? [`Czas prac: ${q.czas}`] : []), `Oferta ważna ${q.waznosc} dni.`,
    ...(q.uwagi ? ['', 'Uwagi: ' + q.uwagi] : []), '',
    'Aby przyjąć ofertę, odpowiedz na tego maila lub zadzwoń: ' + PHONE, SITE].join('\n');
  return { html, text };
}

/* Kalkulacja opłacalności — tylko do kopii właściciela. */
function parseCosts(c, netto) {
  if (!c || typeof c !== 'object') return null;
  const n = v => { const x = Number(v); return Number.isFinite(x) && Math.abs(x) < 1e8 ? x : 0; };
  const mats = (Array.isArray(c.mats) ? c.mats : []).slice(0, 40).map(m => ({ name: oneLine(m.name, 80) || 'Materiał', unit: oneLine(m.unit, 8), qty: n(m.qty), price: n(m.price) })).filter(m => m.qty > 0);
  const inne = (Array.isArray(c.inne) ? c.inne : []).slice(0, 20).map(i => ({ name: oneLine(i.name, 80) || 'Inny koszt', kwota: n(i.kwota) })).filter(i => i.kwota);
  const rh = n(c.osoby) * n(c.dni) * n(c.godz);
  const praca = 0; // ekipa = właściciel + wspólnik, liczymy zarobek na osobę
  const dojazd = n(c.km) * 2 * n(c.dojazdy) * n(c.zlKm);
  const sprzet = n(c.sprzetDzien) * n(c.dni);
  const mat = mats.reduce((a, m) => a + m.qty * m.price, 0);
  const inneSuma = inne.reduce((a, i) => a + i.kwota, 0);
  const razem = praca + dojazd + sprzet + mat + inneSuma;
  if (!razem) return null;
  const zysk = netto - razem;
  return { ...Object.fromEntries(['osoby', 'dni', 'godz', 'km', 'dojazdy', 'zlKm', 'sprzetDzien'].map(k => [k, n(c[k])])), mats, inne, rh, praca, dojazd, sprzet, mat, inneSuma, razem, zysk,
    marza: netto ? zysk / netto : 0, naDzien: n(c.dni) ? zysk / n(c.dni) : 0, naGodz: rh ? zysk / rh : 0, naOsobe: n(c.osoby) ? zysk / n(c.osoby) : 0, naOsobeDzien: n(c.osoby) && n(c.dni) ? zysk / n(c.osoby) / n(c.dni) : 0 };
}
const dec = v => String(Math.round(v * 100) / 100).replace('.', ',');
function ownerBlock(q, c) {
  const td = 'padding:6px 0;border-bottom:1px solid #e6d9b8;vertical-align:top';
  const row = (a, b, strong, color) => `<tr><td style="${td};${strong ? 'font-weight:600' : ''}">${a}</td><td style="${td};text-align:right;white-space:nowrap;${strong ? 'font-weight:600;' : ''}${color ? 'color:' + color : ''}">${b}</td></tr>`;
  const matRows = c.mats.map(m => row(`${esc(m.name)}<br><span style="color:#6b6250;font-size:12px">${dec(m.qty)} ${esc(m.unit)} × ${dec(m.price)} zł</span>`, zlote(m.qty * m.price))).join('');
  return `<div style="background:#fff8e6;border:2px solid #d9b45a;border-radius:12px;padding:16px 18px;margin:0 0 22px;color:#3b3220">
<p style="margin:0 0 4px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#8a6d1f">Tylko dla Ciebie · klient tego nie dostał</p>
<p style="margin:0 0 12px;font-size:22px">Zysk: <strong style="color:${c.zysk < 0 ? '#a2342b' : '#1f6b3a'}">${zlote(c.zysk)}</strong> <span style="font-size:15px">(marża ${Math.round(c.marza * 100)}%)</span></p>
<table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">
${row('Oferta netto', zlote(q.netto), true)}
${row(`Czas pracy: ${dec(c.osoby)} os. × ${dec(c.dni)} dni × ${dec(c.godz)} h`, `${dec(c.rh)} h`)}
${row(`Dojazd: ${dec(c.dojazdy)} × 2 × ${dec(c.km)} km × ${dec(c.zlKm)} zł`, zlote(c.dojazd))}
${row(`Sprzęt: ${dec(c.dni)} dni × ${dec(c.sprzetDzien)} zł`, zlote(c.sprzet))}
${row('Materiały razem', zlote(c.mat))}
${c.inne.map(i => row(esc(i.name), zlote(i.kwota))).join('')}
${row('Koszty razem', zlote(c.razem), true)}
${row('Zysk', zlote(c.zysk), true, c.zysk < 0 ? '#a2342b' : '#1f6b3a')}
${c.osoby > 1 ? row(`Na osobę (${dec(c.osoby)} os.)`, zlote(c.naOsobe), true) : ''}
${c.naOsobeDzien ? row('Na osobę za dzień', zlote(c.naOsobeDzien)) : ''}
${c.rh ? row('Na godzinę pracy (1 osoba)', zlote(c.naGodz)) : ''}
</table>
${c.mats.length ? `<p style="margin:16px 0 4px;font-weight:600">Zestawienie materiałów</p><table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">${matRows}${row('Razem materiały', zlote(c.mat), true)}</table>` : ''}
${q.klient.tel ? `<p style="margin:12px 0 0;font-size:14px">Telefon klienta: <a href="tel:${esc(q.klient.tel.replace(/[^\d+]/g, ''))}" style="color:#3b3220">${esc(q.klient.tel)}</a></p>` : ''}
</div>`;
}

async function handleOffer(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Metoda niedozwolona' }, 405);
  if (!env.PANEL_HASLO) return json({ ok: false, error: 'Panel nie ma jeszcze ustawionego hasła (PANEL_HASLO w Cloudflare).' }, 503);
  if (env.RATE) {
    const { success } = await env.RATE.limit({ key: 'panel-' + (request.headers.get('cf-connecting-ip') || 'x') });
    if (!success) return json({ ok: false, error: 'Za dużo prób. Odczekaj chwilę.' }, 429);
  }
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Nieprawidłowe dane' }, 400); }
  if (!(await sameSecret(body.key || '', env.PANEL_HASLO))) {
    await new Promise(r => setTimeout(r, 800));
    return json({ ok: false, error: 'Złe hasło.' }, 401);
  }
  if (body.mode === 'login') return json({ ok: true });
  const q = parseOffer(body.offer);
  if (!q) return json({ ok: false, error: 'Oferta nie ma żadnej pozycji z ilością.' }, 400);
  const now = new Date();
  const p = Object.fromEntries(new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now).map(x => [x.type, x.value]));
  const nr = `${p.year}${p.month}${p.day}-${p.hour}${p.minute}`;
  const date = `${p.day}.${p.month}.${p.year}`;
  const { html, text } = offerEmail(q, nr, date);
  if (body.mode === 'preview') return json({ ok: true, html, nr });
  if (body.mode !== 'send') return json({ ok: false, error: 'Nieznana operacja' }, 400);
  if (!env.RESEND_API_KEY) return json({ ok: false, error: 'Wysyłka nie jest skonfigurowana.' }, 503);
  if (!isEmail(q.klient.email)) return json({ ok: false, error: 'Wpisz poprawny e-mail klienta.' }, 400);
  const total = q.vat ? `${zlote(q.brutto)} brutto` : `${zlote(q.netto)} netto`;
  try {
    await send(env, { from: env.FROM, to: [q.klient.email], reply_to: env.OWNER, subject: `Oferta nr ${nr}: ${total} — Malowanie Bielsko`, html, text });
  } catch (e) {
    console.error('Oferta nieudana', e);
    return json({ ok: false, error: 'Nie udało się wysłać maila. Spróbuj ponownie.' }, 502);
  }
  const c = parseCosts(body.offer.koszty, q.netto);
  try {
    await send(env, {
      from: env.FROM, to: [env.OWNER], reply_to: q.klient.email,
      subject: `Kopia oferty ${nr}: ${q.klient.imie || q.klient.email} — ${total}${c ? ` · zysk ${zlote(c.zysk)} (${Math.round(c.marza * 100)}%)` : ''}`,
      html: html.replace('<!--OWNER-->', c ? ownerBlock(q, c) : q.klient.tel ? `<p style="font-size:14px">Telefon klienta: ${esc(q.klient.tel)}</p>` : ''),
      text: (c ? `ZYSK: ${zlote(c.zysk)} (marża ${Math.round(c.marza * 100)}%), koszty ${zlote(c.razem)}\n\n` : '') + text
    });
  } catch (e) { console.error('Kopia dla właściciela nieudana', e); }
  return json({ ok: true, nr, total });
}

// Safari/iOS odtwarza <video> tylko, gdy serwer obsługuje Range (odpowiedź 206).
async function serveVideo(request, env) {
  const plain = new Request(request.url, { method: 'GET' });
  const res = await env.ASSETS.fetch(plain);
  if (!res.ok) return res;
  const body = await res.arrayBuffer();
  const size = body.byteLength;
  const headers = new Headers(res.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'public, max-age=604800');
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (!match || (match[1] === '' && match[2] === '')) {
    headers.set('Content-Length', String(size));
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
  }
  let start, end;
  if (match[1] === '') { start = Math.max(0, size - Number(match[2])); end = size - 1; }
  else { start = Number(match[1]); end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1); }
  if (start >= size || start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(request.method === 'HEAD' ? null : body.slice(start, end + 1), { status: 206, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/assets/video/') && env.ASSETS && (request.method === 'GET' || request.method === 'HEAD')) return serveVideo(request, env);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : json({ ok: false }, 404);
    if (url.pathname === '/api/oferta') return handleOffer(request, env);
    if (url.pathname !== '/api/wycena') return json({ ok: false, error: 'Nie znaleziono' }, 404);
    if (!env.RESEND_API_KEY) return json({ ok: false, error: 'Wysyłka nie jest jeszcze skonfigurowana.' }, 503);
    if (request.method !== 'POST') return json({ ok: false, error: 'Metoda niedozwolona' }, 405);
    if (env.RATE) {
      const { success } = await env.RATE.limit({ key: request.headers.get('cf-connecting-ip') || 'x' });
      if (!success) return json({ ok: false, error: 'Za dużo zgłoszeń. Spróbuj za chwilę lub zadzwoń.' }, 429);
    }

    let form;
    try { form = await request.formData(); } catch { return json({ ok: false, error: 'Nieprawidłowe dane' }, 400); }
    if (clean(form.get('strona_www'))) return json({ ok: true }); // pułapka na boty

    const rodzaj = form.get('rodzaj') === 'zdjecia' ? 'zdjecia' : 'telefon';
    const imie = oneLine(form.get('imie'), 60);
    const telefon = oneLine(form.get('telefon'), 30);
    const email = oneLine(form.get('email'), 120);
    const miejscowosc = oneLine(form.get('miejscowosc'), 80);
    const kiedy = oneLine(form.get('kiedy'), 40);
    if (!imie || telefon.replace(/\D/g, '').length < 9 || form.get('zgoda') !== 'on')
      return json({ ok: false, error: 'Uzupełnij imię, telefon i zgodę.' }, 400);
    if (rodzaj === 'zdjecia' && !miejscowosc) return json({ ok: false, error: 'Podaj miejscowość.' }, 400);
    const quote = parseQuote(form.get('wycena_json'));

    const attachments = [];
    let total = 0;
    for (const [i, f] of form.getAll('zdjecia').filter(f => f && typeof f === 'object' && f.size > 0).slice(0, MAX_FILES).entries()) {
      if (!/^image\//.test(f.type) || (total += f.size) > MAX_TOTAL) continue;
      const ext = (f.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
      attachments.push({ filename: `zdjecie-${i + 1}.${ext}`, content: toB64(new Uint8Array(await f.arrayBuffer())) });
    }

    const ownerText = [
      rodzaj === 'telefon' ? '📞 PROŚBA O TELEFON' : '📷 ZGŁOSZENIE ZE ZDJĘCIAMI',
      '',
      `Imię: ${imie}`,
      `Telefon: ${telefon}`,
      ...(rodzaj === 'telefon' ? [`Kiedy dzwonić: ${kiedy || 'Jak najszybciej'}`] : [`Termin prac: ${oneLine(form.get('termin')) || '—'}`]),
      `E-mail: ${email || '—'}`,
      `Miejscowość: ${miejscowosc || '—'}`,
      '',
      '--- Z kalkulatora ---',
      clean(form.get('podsumowanie'), 4000) || '—',
      ...(rodzaj === 'zdjecia' ? ['', '--- Wiadomość ---', clean(form.get('wiadomosc'), 3000) || '—', '', `Zdjęcia w załączniku: ${attachments.length}`] : []),
      '',
      `Wysłano: ${new Date().toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw' })}`
    ].join('\n');

    try {
      await send(env, {
        from: env.FROM, to: [env.OWNER],
        ...(isEmail(email) ? { reply_to: email } : {}),
        subject: `${rodzaj === 'telefon' ? '📞 Zadzwoń' : '📷 Wycena'}: ${imie}, tel. ${telefon}${miejscowosc ? ', ' + miejscowosc : ''}${quote ? ' — ' + range(quote.total) : ''}`,
        text: ownerText,
        ...(attachments.length ? { attachments } : {})
      });
    } catch (e) {
      console.error('Mail do właściciela nieudany', e);
      return json({ ok: false, error: 'Nie udało się wysłać wiadomości.' }, 502);
    }

    let mailed = false;
    if (isEmail(email)) {
      try {
        const { html, text } = clientEmail({ imie, rodzaj, kiedy, quote, individual: quote ? quote.individual : [] });
        await send(env, { from: env.FROM, to: [email], reply_to: env.OWNER, subject: quote ? `Twoja wstępna wycena: ${range(quote.total)} netto — Malowanie Bielsko` : 'Dziękujemy za kontakt — Malowanie Bielsko', html, text });
        mailed = true;
      } catch (e) { console.error('Mail do klienta nieudany', e); }
    }
    return json({ ok: true, mailed });
  }
};
