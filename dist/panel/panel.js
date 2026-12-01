/* Panel wycen: wpisujesz metry, panel liczy ofertę, Worker (/api/oferta) robi z niej maila do klienta.
   Wersja robocza i lista wysłanych ofert są zapisywane tylko na tym urządzeniu (localStorage). */
(() => {
  const D = JSON.parse(document.getElementById('pn-data').textContent);
  const byId = Object.fromEntries(D.catalog.map(c => [c.id, c]));
  const $ = id => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} }
  };
  const zl = n => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0, useGrouping: 'always' }).format(Math.round(n)) + ' zł';
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ROOMS = ['Salon', 'Sypialnia', 'Kuchnia', 'Łazienka', 'Korytarz', 'Przedpokój', 'Pokój dziecięcy', 'Gabinet', 'Klatka schodowa', 'Poddasze', 'Garaż', 'Całe mieszkanie', 'Cały dom'];

  const blankLine = () => ({ t: 'mal', name: '', qty: '', unit: 'm²', rate: String(byId.mal.range[0]) });
  const blankRoom = n => ({ name: n ? `Pomieszczenie ${n}` : 'Salon', lines: [blankLine()] });
  const K = D.koszty;
  const blankCosts = () => ({ osoby: String(K.ekipa.osoby), dni: '', godz: String(K.ekipa.godzinyDziennie), km: '', dojazdy: '', zlKm: String(K.dojazd.zlZaKm).replace('.', ','), sprzet: String(K.sprzetZaDzien), mats: [], inne: [] });
  const blank = () => ({ klient: { imie: '', email: '', tel: '', adres: '' }, rooms: [blankRoom()], korekta: '', vat: '8', termin: '', czas: '', waznosc: '30', uwagi: '', minimum: true, koszty: blankCosts() });

  let S = store.get('mb-panel-draft', null) || blank();
  if (!S.koszty) S.koszty = blankCosts();
  delete S.koszty.stawkaH; // ekipa = właściciel + wspólnik, bez kosztu robocizny
  let key = store.get('mb-panel-key', '');

  /* ---------- obliczenia (te same zasady liczy Worker) ---------- */
  function totals() {
    let base = 0;
    S.rooms.forEach(r => r.lines.forEach(l => { base += Math.round(num(l.qty) * num(l.rate) * 100) / 100; }));
    const k = Math.max(-50, Math.min(100, num(S.korekta)));
    let netto = Math.round(base * (1 + k / 100));
    const minimum = S.minimum && netto > 0 && netto < D.minimum;
    if (minimum) netto = D.minimum;
    const vat = Number(S.vat) || 0;
    return { base, k, netto, minimum, vat, brutto: Math.round(netto * (1 + vat / 100)) };
  }

  /* ---------- kalkulacja opłacalności (tylko dla właściciela) ---------- */
  const matById = Object.fromEntries(K.materialy.map(m => [m.id, m]));
  function autoMaterials() {
    const need = {};
    S.rooms.forEach(r => r.lines.forEach(l => {
      const use = K.zuzycie[l.t.startsWith('glm_') ? 'glm' : l.t.startsWith('gl_') ? 'gl' : l.t];
      if (use) Object.entries(use).forEach(([id, per]) => { need[id] = (need[id] || 0) + per * num(l.qty); });
    }));
    const keepManual = S.koszty.mats.filter(m => !m.auto);
    const auto = K.materialy.filter(m => need[m.id] > 0).map(m => {
      const q = ['szt.', 'worek'].includes(m.unit) ? Math.ceil(need[m.id]) : Math.ceil(need[m.id] * 10) / 10;
      return { auto: true, name: m.name, unit: m.unit, qty: String(q).replace('.', ','), price: String(m.price).replace('.', ',') };
    });
    S.koszty.mats = [...auto, ...keepManual];
  }
  function costs() {
    const c = S.koszty, t = totals();
    const osoby = num(c.osoby), dni = num(c.dni), godz = num(c.godz);
    const rh = osoby * dni * godz;
    const praca = 0;
    const dojazdy = c.dojazdy !== '' ? num(c.dojazdy) : Math.ceil(dni);
    const dojazd = num(c.km) * 2 * dojazdy * num(c.zlKm);
    const sprzet = num(c.sprzet) * dni;
    const mat = c.mats.reduce((a, m) => a + num(m.qty) * num(m.price), 0);
    const inne = c.inne.reduce((a, x) => a + num(x.kwota), 0);
    const razem = praca + dojazd + sprzet + mat + inne;
    const zysk = t.netto - razem;
    return { rh, praca, dojazdy, dojazd, sprzet, mat, inne, razem, netto: t.netto, zysk, marza: t.netto ? zysk / t.netto : 0,
      naGodz: rh ? zysk / rh : 0, naDzien: dni ? zysk / dni : 0, naOsobe: osoby ? zysk / osoby : 0, naOsobeDzien: osoby && dni ? zysk / osoby / dni : 0, osoby, used: razem > 0 };
  }
  function costsHtml() {
    const c = S.koszty;
    $('c-mats').innerHTML = c.mats.length ? c.mats.map((m, i) => `<div class="pn-line pn-mat" data-i="${i}">
      <label class="pn-full">Materiał<input data-m="name" value="${esc(m.name)}"></label>
      <label>Ilość<span class="pn-unit"><input data-m="qty" inputmode="decimal" value="${esc(m.qty)}"><em><input data-m="unit" value="${esc(m.unit)}" aria-label="Jednostka" class="pn-unit-in"></em></span></label>
      <label>Cena zł/${esc(m.unit || 'j.')}<input data-m="price" inputmode="decimal" value="${esc(m.price)}"></label>
      <div class="pn-line-foot"><span class="pn-hint">${m.auto ? 'z norm zużycia' : 'dodane ręcznie'}</span><strong class="pn-line-sum">${zl(num(m.qty) * num(m.price))}</strong><button type="button" class="pn-x" data-del="mat" aria-label="Usuń materiał">Usuń</button></div>
    </div>`).join('') : '<p class="pn-hint">Brak materiałów. Kliknij „Przelicz z metrów”.</p>';
    $('c-inne').innerHTML = c.inne.map((x, i) => `<div class="pn-other" data-i="${i}">
      <label class="pn-grow">Koszt<input data-o="name" value="${esc(x.name)}" placeholder="np. kontener"></label>
      <label class="pn-amount">Kwota zł<input data-o="kwota" inputmode="decimal" value="${esc(x.kwota)}"></label>
      <button type="button" class="pn-x" data-del="inne" aria-label="Usuń koszt">Usuń</button></div>`).join('');
    document.querySelectorAll('[data-c]').forEach(el => { el.value = c[el.dataset.c]; });
    $('c-mat-hint').textContent = 'Ilości z norm zużycia na m² (content/koszty.json). Popraw je, jeśli kupujesz inaczej.';
  }
  function costsUpdate() {
    const x = costs(), pct = v => Math.round(v * 100) + '%';
    const row = (a, b, cls = '') => `<tr class="${cls}"><td>${a}</td><td>${b}</td></tr>`;
    $('c-result').innerHTML = x.used ? `<table>
      ${row(`Dojazd (${x.dojazdy} × 2 × ${esc(S.koszty.km || 0)} km)`, zl(x.dojazd))}
      ${row('Sprzęt (amortyzacja)', zl(x.sprzet))}
      ${row('Materiały', zl(x.mat))}
      ${x.inne ? row('Inne koszty', zl(x.inne)) : ''}
      ${row('Koszty razem', zl(x.razem), 'pn-sum')}
      ${row('Oferta netto', zl(x.netto))}
      ${row('Zysk', zl(x.zysk), 'pn-sum ' + (x.zysk < 0 ? 'pn-neg' : 'pn-pos'))}
      ${row('Marża', pct(x.marza))}
      ${x.osoby > 1 ? row(`Na osobę (${x.osoby} os.)`, zl(x.naOsobe), 'pn-sum') : ''}
      ${x.naOsobeDzien ? row('Na osobę za dzień', zl(x.naOsobeDzien)) : ''}
      ${x.rh ? row('Na godzinę pracy (1 osoba)', zl(x.naGodz)) : ''}
    </table>` : '<p class="pn-hint">Wpisz dni pracy, dojazd i materiały, a zobaczysz zysk.</p>';
    $('c-zysk-head').textContent = x.used ? `zysk ${zl(x.zysk)} · ${pct(x.marza)}` : '';
    $('c-zysk-head').className = x.used && x.zysk < 0 ? 'pn-neg' : '';
    document.querySelectorAll('.pn-mat').forEach(el => { const m = S.koszty.mats[el.dataset.i]; el.querySelector('.pn-line-sum').textContent = zl(num(m.qty) * num(m.price)); });
  }

  /* ---------- widok ---------- */
  const opt = sel => D.catalog.map(c => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.id === 'inna' ? 'Inna pozycja (własna nazwa)' : c.name)}</option>`).join('');
  function lineHtml(l, ri, li) {
    const c = byId[l.t] || byId.inna;
    const sum = num(l.qty) * num(l.rate);
    return `<div class="pn-line" data-r="${ri}" data-l="${li}">
      <label class="pn-full">Praca<select data-f="t">${opt(l.t)}</select></label>
      ${l.t === 'inna' ? `<label class="pn-full">Nazwa pozycji<input data-f="name" value="${esc(l.name)}" placeholder="np. malowanie balustrady"></label>` : ''}
      <label>Ilość<span class="pn-unit"><input data-f="qty" inputmode="decimal" value="${esc(l.qty)}" placeholder="0"><em>${l.t === 'inna'
        ? `<select data-f="unit" aria-label="Jednostka">${['m²', 'mb', 'szt.', 'kpl.'].map(u => `<option${u === l.unit ? ' selected' : ''}>${u}</option>`).join('')}</select>` : esc(c.unit)}</em></span></label>
      <label>Cena zł/${esc(l.t === 'inna' ? l.unit : c.unit)}<input data-f="rate" inputmode="decimal" value="${esc(l.rate)}"></label>
      <div class="pn-line-foot">
        <span class="pn-hint">${c.range ? `cennik ${c.range[0]}–${c.range[1]} zł` : '&nbsp;'}</span>
        <strong class="pn-line-sum">${zl(sum)}</strong>
        <button type="button" class="pn-x" data-act="del-line" aria-label="Usuń pozycję">Usuń</button>
      </div>
    </div>`;
  }
  function roomsHtml() {
    return S.rooms.map((r, ri) => {
      const sum = r.lines.reduce((a, l) => a + num(l.qty) * num(l.rate), 0);
      return `<section class="pn-card pn-room" data-r="${ri}">
        <div class="pn-room-head">
          <label class="pn-grow">Pomieszczenie<input data-rf="name" list="pn-room-names" value="${esc(r.name)}"></label>
          ${S.rooms.length > 1 ? `<button type="button" class="pn-x" data-act="del-room" aria-label="Usuń pomieszczenie">Usuń</button>` : ''}
        </div>
        ${r.lines.map((l, li) => lineHtml(l, ri, li)).join('')}
        <div class="pn-room-foot">
          <button type="button" class="pn-btn pn-btn--small pn-btn--ghost" data-act="add-line">+ Pozycja</button>
          <span>Razem: <strong>${zl(sum)}</strong></span>
        </div>
      </section>`;
    }).join('') + `<datalist id="pn-room-names">${ROOMS.map(n => `<option value="${n}">`).join('')}</datalist>`;
  }
  function render() { $('pn-rooms').innerHTML = roomsHtml(); costsHtml(); fillForm(); update(); }
  function fillForm() {
    $('k-imie').value = S.klient.imie; $('k-email').value = S.klient.email; $('k-tel').value = S.klient.tel; $('k-adres').value = S.klient.adres;
    $('o-korekta').value = S.korekta; $('o-vat').value = S.vat; $('o-termin').value = S.termin; $('o-czas').value = S.czas;
    $('o-waznosc').value = S.waznosc; $('o-uwagi').value = S.uwagi; $('o-minimum').checked = S.minimum;
  }
  function update() {
    const t = totals();
    $('pn-total').textContent = zl(t.netto);
    $('pn-total-b').textContent = t.vat ? `brutto ${zl(t.brutto)} (VAT ${t.vat}%)${t.minimum ? ' · minimum' : ''}` : (t.minimum ? 'minimalne zlecenie' : '');
    document.querySelectorAll('.pn-room').forEach(sec => {
      const r = S.rooms[sec.dataset.r];
      sec.querySelector('.pn-room-foot strong').textContent = zl(r.lines.reduce((a, l) => a + num(l.qty) * num(l.rate), 0));
      sec.querySelectorAll('.pn-line').forEach(el => { const l = r.lines[el.dataset.l]; el.querySelector('.pn-line-sum').textContent = zl(num(l.qty) * num(l.rate)); });
    });
    costsUpdate();
    store.set('mb-panel-draft', S);
  }

  /* ---------- zdarzenia ---------- */
  const rooms = $('pn-rooms');
  rooms.addEventListener('input', e => {
    const el = e.target, sec = el.closest('.pn-room'); if (!sec) return;
    const r = S.rooms[sec.dataset.r];
    if (el.dataset.rf) { r[el.dataset.rf] = el.value; return update(); }
    const line = el.closest('.pn-line'); if (!line || !el.dataset.f) return;
    const l = r.lines[line.dataset.l];
    if (el.dataset.f === 't') {
      l.t = el.value; const c = byId[l.t];
      if (c.range) { l.rate = String(c.range[0]); l.unit = c.unit; } else { l.rate = ''; }
      return render();
    }
    l[el.dataset.f] = el.value;
    if (el.dataset.f === 'unit') return render();
    update();
  });
  rooms.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const ri = b.closest('.pn-room').dataset.r, r = S.rooms[ri];
    if (b.dataset.act === 'add-line') { r.lines.push(blankLine()); render(); [...rooms.querySelectorAll(`.pn-room[data-r="${ri}"] .pn-line select`)].pop()?.focus(); }
    if (b.dataset.act === 'del-line') { r.lines.splice(b.closest('.pn-line').dataset.l, 1); if (!r.lines.length) r.lines.push(blankLine()); render(); }
    if (b.dataset.act === 'del-room' && confirm(`Usunąć „${r.name}”?`)) { S.rooms.splice(ri, 1); render(); }
  });
  $('pn-add-room').addEventListener('click', () => { S.rooms.push(blankRoom(S.rooms.length + 1)); render(); const all = rooms.querySelectorAll('.pn-room'); const last = all[all.length - 1]; last.scrollIntoView({ block: 'start' }); last.querySelector('input').select(); });
  const bind = (id, set) => $(id).addEventListener('input', e => { set(e.target.type === 'checkbox' ? e.target.checked : e.target.value); update(); });
  bind('k-imie', v => S.klient.imie = v); bind('k-email', v => S.klient.email = v.trim()); bind('k-tel', v => S.klient.tel = v); bind('k-adres', v => S.klient.adres = v);
  bind('o-korekta', v => S.korekta = v); bind('o-vat', v => S.vat = v); bind('o-termin', v => S.termin = v); bind('o-czas', v => S.czas = v);
  bind('o-waznosc', v => S.waznosc = v); bind('o-uwagi', v => S.uwagi = v); bind('o-minimum', v => S.minimum = v);
  const box = $('pn-costs');
  box.addEventListener('toggle', () => { if (box.open && !S.koszty.mats.length && totals().base > 0) { autoMaterials(); render(); } });
  box.addEventListener('input', e => {
    const el = e.target, c = S.koszty;
    if (el.dataset.c) c[el.dataset.c] = el.value;
    else if (el.dataset.m) { const m = c.mats[el.closest('.pn-mat').dataset.i]; m[el.dataset.m] = el.value; if (el.dataset.m === 'unit' || el.dataset.m === 'name') m.auto = false; }
    else if (el.dataset.o) c.inne[el.closest('.pn-other').dataset.i][el.dataset.o] = el.value;
    update();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    if (b.dataset.del === 'mat') S.koszty.mats.splice(b.closest('.pn-mat').dataset.i, 1);
    else S.koszty.inne.splice(b.closest('.pn-other').dataset.i, 1);
    render();
  });
  $('c-mat-auto').addEventListener('click', () => { autoMaterials(); render(); });
  $('c-mat-add').addEventListener('click', () => { S.koszty.mats.push({ auto: false, name: '', unit: 'szt.', qty: '', price: '' }); render(); [...document.querySelectorAll('.pn-mat [data-m=name]')].pop()?.focus(); });
  $('c-inne-add').addEventListener('click', () => { S.koszty.inne.push({ name: '', kwota: '' }); render(); [...document.querySelectorAll('.pn-other [data-o=name]')].pop()?.focus(); });

  $('pn-new').addEventListener('click', () => { if (confirm('Zacząć nową ofertę? Obecne dane znikną z formularza.')) { S = blank(); render(); scrollTo(0, 0); } });

  /* ---------- komunikacja z Workerem ---------- */
  const costsPayload = () => {
    const x = costs(); if (!x.used) return null;
    const c = S.koszty;
    return {
      osoby: num(c.osoby), dni: num(c.dni), godz: num(c.godz), km: num(c.km), dojazdy: x.dojazdy, zlKm: num(c.zlKm), sprzetDzien: num(c.sprzet),
      praca: x.praca, dojazd: x.dojazd, sprzet: x.sprzet, mat: x.mat, inneSuma: x.inne, razem: x.razem, zysk: x.zysk, marza: x.marza, naDzien: x.naDzien, naGodz: x.naGodz, rh: x.rh,
      mats: c.mats.filter(m => num(m.qty) > 0).map(m => ({ name: m.name, unit: m.unit, qty: num(m.qty), price: num(m.price) })),
      inne: c.inne.filter(i => num(i.kwota)).map(i => ({ name: i.name || 'Inny koszt', kwota: num(i.kwota) }))
    };
  };
  const payload = () => ({
    koszty: costsPayload(),
    klient: S.klient, korekta: num(S.korekta), vat: Number(S.vat) || 0, termin: S.termin, czas: S.czas, waznosc: num(S.waznosc) || 30, uwagi: S.uwagi, minimum: S.minimum,
    rooms: S.rooms.map(r => ({ name: r.name, lines: r.lines.filter(l => num(l.qty) > 0).map(l => ({ name: l.t === 'inna' ? l.name : byId[l.t].name, qty: num(l.qty), unit: l.t === 'inna' ? l.unit : byId[l.t].unit, rate: num(l.rate) })) })).filter(r => r.lines.length)
  });
  async function api(mode, offer) {
    const res = await fetch('/api/oferta', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, mode, offer }) });
    let data = {}; try { data = await res.json(); } catch {}
    if (res.status === 401) { logout(); throw new Error('Złe hasło — zaloguj się ponownie.'); }
    if (!res.ok || !data.ok) throw new Error(data.error || 'Coś poszło nie tak. Spróbuj ponownie.');
    return data;
  }

  const dlg = $('pn-dialog'), frame = $('pn-frame'), sendErr = $('pn-send-error');
  let lastOffer = null;
  $('pn-preview').addEventListener('click', async () => {
    const o = payload();
    if (!o.rooms.length) return alert('Wpisz ilość przynajmniej w jednej pozycji.');
    const btn = $('pn-preview'); btn.disabled = true; btn.textContent = 'Przygotowuję…';
    try {
      const { html } = await api('preview', o);
      lastOffer = o; frame.srcdoc = html; sendErr.textContent = '';
      $('pn-send').disabled = false; $('pn-send').textContent = 'Wyślij do klienta';
      dlg.showModal();
    } catch (e) { alert(e.message); }
    finally { btn.disabled = false; btn.textContent = 'Podgląd i wysyłka'; }
  });
  $('pn-print').addEventListener('click', () => frame.contentWindow?.print());
  $('pn-send').addEventListener('click', async () => {
    const o = lastOffer, email = o.klient.email;
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { sendErr.textContent = 'Wpisz poprawny e-mail klienta (sekcja Klient).'; return; }
    if (!confirm(`Wysłać ofertę na ${email}?`)) return;
    const btn = $('pn-send'); btn.disabled = true; btn.textContent = 'Wysyłam…';
    try {
      const { nr, total } = await api('send', o);
      const list = store.get('mb-panel-sent', []);
      list.unshift({ nr, date: new Date().toISOString(), email, imie: o.klient.imie, total, state: JSON.parse(JSON.stringify(S)) });
      store.set('mb-panel-sent', list.slice(0, 50));
      btn.textContent = 'Wysłano ✓';
      sendErr.textContent = '';
      setTimeout(() => { dlg.close(); if (confirm(`Oferta ${nr} wysłana na ${email}. Kopia jest na kontakt@.\n\nWyczyścić formularz na następną wycenę?`)) { S = blank(); render(); scrollTo(0, 0); } }, 400);
    } catch (e) { sendErr.textContent = e.message; btn.disabled = false; btn.textContent = 'Wyślij do klienta'; }
  });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

  /* ---------- historia ---------- */
  $('pn-history-btn').addEventListener('click', () => {
    const list = store.get('mb-panel-sent', []);
    $('pn-history-list').innerHTML = list.length ? list.map((o, i) => `<li><div><strong>${esc(o.imie || o.email)}</strong><span>${esc(o.nr)} · ${new Date(o.date).toLocaleDateString('pl-PL')} · ${esc(o.total)}</span></div><button type="button" class="pn-btn pn-btn--small pn-btn--ghost" data-i="${i}">Wczytaj kopię</button></li>`).join('') : '<li class="pn-hint">Jeszcze nic nie wysłano z tego urządzenia.</li>';
    $('pn-history').showModal();
  });
  $('pn-history-list').addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const o = store.get('mb-panel-sent', [])[b.dataset.i];
    if (o && confirm('Wczytać tę ofertę do formularza? Możesz ją poprawić i wysłać ponownie.')) { S = JSON.parse(JSON.stringify(o.state)); render(); $('pn-history').close(); scrollTo(0, 0); }
  });

  /* ---------- logowanie ---------- */
  function show(app) {
    $('pn-login').hidden = app; $('pn-app').hidden = !app; $('pn-bar').hidden = !app;
    $('pn-history-btn').hidden = !app; $('pn-new').hidden = !app;
    if (app) render(); else $('pn-pass').focus();
  }
  function logout() { key = ''; store.del('mb-panel-key'); dlg.open && dlg.close(); show(false); }
  $('pn-login-form').addEventListener('submit', async e => {
    e.preventDefault();
    key = $('pn-pass').value; $('pn-login-error').textContent = '';
    try { await api('login'); store.set('mb-panel-key', key); show(true); }
    catch (err) { $('pn-login-error').textContent = err.message.replace(' — zaloguj się ponownie', ''); key = ''; }
  });
  show(!!key);
})();
