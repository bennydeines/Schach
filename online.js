/* ============================================================
   Online-Fernschach per Link (ohne Server, ohne Konto)
   - Der komplette Partiestand steckt im Link: ...index.html#fs=<code>
   - Jeder Zug erzeugt einen neuen Link, den man per WhatsApp & Co. schickt
   - Partien werden zusätzlich lokal gespeichert (Liste unter "Online")
   ============================================================ */
(function () {
  'use strict';
  const A = window.App;
  const Core = A.Core;
  const $ = (id) => document.getElementById(id);
  const esc = A.esc;
  const KEY = 'bvm_corr_v1';
  const DAY = 86400000;
  const TCS = [{ l: '1 Tag', ms: DAY }, { l: '3 Tage', ms: 3 * DAY }, { l: '1 Woche', ms: 7 * DAY }, { l: 'Ohne Limit', ms: 0 }];
  const tcLabel = (ms) => (TCS.find(t => t.ms === ms) || { l: Math.round(ms / DAY) + ' Tage' }).l;
  const nowSec = () => Math.floor(Date.now() / 1000);

  // ---------------- Speicher ----------------
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  function putRec(rec) { const s = load(); s[rec.st.i] = rec; save(s); updateBadge(); }

  // ---------------- Kodierung ----------------
  function b64urlEncode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }
  function encode(st) {
    const o = { v: 1, i: st.i, n: st.n, t: st.t, s: st.s, m: st.m.join(' '), z: st.ts.map((x, k) => (x - (k ? st.ts[k - 1] : st.s)).toString(36)).join('.') };
    if (st.r) { o.r = st.r; o.w = st.w; }
    if (st.d === 0 || st.d === 1) o.d = st.d;
    return b64urlEncode(JSON.stringify(o));
  }
  function decode(code) {
    const o = JSON.parse(b64urlDecode(code));
    if (o.v !== 1 || typeof o.i !== 'string' || !Array.isArray(o.n) || o.n.length !== 2) throw new Error('Ungültiger Link');
    const m = o.m ? o.m.split(' ') : [];
    const z = o.z ? o.z.split('.') : [];
    if (z.length !== m.length) throw new Error('Link beschädigt');
    const ts = []; let last = o.s;
    for (const d of z) { last += parseInt(d, 36); ts.push(last); }
    const st = { i: o.i, n: [String(o.n[0]).slice(0, 16), String(o.n[1]).slice(0, 16)], t: +o.t || 0, s: +o.s, m, ts, r: o.r || null, w: o.w || null, d: (o.d === 0 || o.d === 1) ? o.d : -1 };
    const p = Core.Position.fromFen(Core.START_FEN);   // Züge prüfen
    for (const u of m) if (!p.makeUci(u)) throw new Error('Link enthält ungültige Züge');
    return st;
  }
  function linkFor(st) { return location.href.split('#')[0] + '#fs=' + encode(st); }

  // ---------------- Zeit ----------------
  const stm = (st) => st.m.length % 2;
  const deadline = (st) => st.t ? ((st.ts.length ? st.ts[st.ts.length - 1] : st.s) * 1000 + st.t) : null;
  function fmtRemain(ms) {
    if (ms <= 0) return 'abgelaufen';
    const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / 3600000), m = Math.floor(ms % 3600000 / 60000);
    if (d > 0) return `${d} T ${h} h`;
    if (h > 0) return `${h} h ${m} min`;
    return `${Math.max(1, m)} min`;
  }
  const remainText = (st) => st.t ? fmtRemain(deadline(st) - Date.now()) : 'ohne Limit';

  // ---------------- Partie öffnen ----------------
  function openGame(id, opts) {
    opts = opts || {};
    const rec = load()[id];
    if (!rec) { A.toast('Partie nicht gefunden.'); return; }
    const st = rec.st, me = rec.me;
    A.stopEverything();
    A.closeDlg();
    const g = A.newGameState({ mode: 'corr', names: { w: st.n[0], b: st.n[1] }, human: [me === 0, me === 1], tc: 0 });
    const p = Core.Position.fromFen(Core.START_FEN);
    for (const u of st.m) { const mv = p.moveFromUci(u); const color = p.side; const san = p.toSan(mv); p.make(mv); g.moves.push({ uci: u, san, fen: p.fen(), color }); }
    g.pos = p; g.view = g.moves.length; g.running = true;
    g.corr = { id, me, st, pending: false };
    const announceResult = st.r && opts.newResult;
    if (st.r && !announceResult) { g.result = st.r; g.reason = st.w; }
    A.G = g;
    A.showScreen('game');
    A.setPanelMode('play');
    A.board.setFlipped(me === 1);
    const n = g.moves.length;
    const animate = opts.animate && n > 0 && g.moves[n - 1].color !== me;
    if (animate) { g.view = n - 1; A.renderAll(false); setTimeout(() => { if (A.G === g) A.goTo(n); }, 450); }
    else A.renderAll(false);
    renderBar();
    if (announceResult) { A.endGame(st.r, st.w, { fromLink: true }); return; }
    if (st.r) { A.showComment('Partie beendet: ' + st.w + '. Ab in die Analyse!'); return; }
    const myName = st.n[me], opp = st.n[1 - me];
    if (st.m.length === 0) {
      A.showComment(me === 0 ? `Neue Partie gegen ${opp}! Du fängst an, ${myName}. Benny ist gespannt.` : `Herausforderung steht! Jetzt den Link an ${opp} schicken.`);
      return;
    }
    if (stm(st) === me) {
      const vars = { P: myName, O: opp, T: remainText(st) };
      if (animate) {
        // Erst prüfen, ob der Gegnerzug ein Patzer war – dann lieber sticheln
        A.evalPosition(n - 1).then(() => A.evalPosition(n)).then(() => {
          if (A.G !== g) return;
          const e0 = g.evals[n - 1], e1 = g.evals[n];
          const sg = me === 0 ? -1 : 1; // Sicht des Gegners
          const drop = (e0 != null && e1 != null) ? winPct(sg * e0) - winPct(sg * e1) : 0;
          if (drop >= 20) A.sayEvent(/^benny$/i.test(opp) ? 'blunderBenny' : 'blunder', { P: opp, O: myName }, { force: true });
          else A.sayEvent('corrYourTurn', vars, { force: true });
        });
      } else A.sayEvent('corrYourTurn', vars, { force: true });
    } else A.sayEvent('corrWaiting', { P: myName, O: opp }, { force: true });
  }
  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-3000, Math.min(3000, cp)))) - 1);

  // ---------------- Statusleiste in der Partie ----------------
  function btn(label, cls, fn) { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; }
  function renderBar() {
    const G = A.G; if (!G || G.mode !== 'corr') return;
    const c = G.corr, st = c.st, me = c.me, opp = st.n[1 - me];
    const s = $('corr-status'), box = $('corr-btns');
    box.innerHTML = '';
    if (G.result) {
      s.innerHTML = `Partie beendet: <b>${esc(G.reason || '')}</b> (${esc(G.result.replace('1/2-1/2', '½–½'))})`;
      if (c.unsent) box.append(btn('📤 Ergebnis an ' + opp + ' senden', 'primary', send));
      box.append(btn('Analysieren', '', () => A.loadIntoAnalysis(Core.START_FEN, st.m, { w: st.n[0], b: st.n[1] }, st.r)));
      return;
    }
    if (c.pending) {
      const last = G.moves[G.moves.length - 1];
      s.innerHTML = `Dein Zug: <b>${esc(A.figSan(last.san))}</b> – jetzt an ${esc(opp)} senden?`;
      box.append(btn('✓ Zug senden', 'primary', () => { commit(); send(); }), btn('↶ Ändern', '', () => { A.undoMoves(1); c.pending = false; renderBar(); }));
      return;
    }
    if (stm(st) === me) {
      s.innerHTML = st.m.length === 0 && me === 0
        ? `<b>Du hast Weiß.</b> Mach deinen ersten Zug, dann schickst du ihn an ${esc(opp)}.`
        : `<b>Du bist dran</b> · Zeit: ${esc(remainText(st))}`;
      if (st.d === 1 - me) {
        s.innerHTML += `<br>🤝 ${esc(opp)} bietet Remis an. (Wenn du ziehst, ist es abgelehnt.)`;
        box.append(btn('Remis annehmen', 'primary', () => A.endGame('1/2-1/2', 'Remis vereinbart')));
      }
      box.append(btn('⚑ Aufgeben', 'danger', resign));
    } else {
      s.innerHTML = `Warte auf <b>${esc(opp)}</b> · ${esc(opp)} hat noch ${esc(remainText(st))}` + (st.d === me ? '<br>🤝 Dein Remisangebot läuft.' : '');
      box.append(btn('📤 Link nochmal senden', '', send));
      if (st.d !== me && st.m.length >= 2) box.append(btn('½ Remis anbieten', '', offerDraw));
      box.append(btn('⚑ Aufgeben', 'danger', resign));
    }
  }

  function commit() {
    const G = A.G, c = G.corr, st = c.st;
    const ms = G.moves.map(m => m.uci);
    const t = nowSec();
    const grew = ms.length > st.m.length;
    while (st.ts.length < ms.length) st.ts.push(t);
    st.ts.length = ms.length;
    st.m = ms;
    if (grew && st.d === 1 - c.me) st.d = -1;          // Ziehen = Remisangebot abgelehnt
    st.r = G.result || null; st.w = G.result ? G.reason : null;
    c.pending = false; c.unsent = true;
    putRec({ st, me: c.me });
    renderBar();
  }

  function shareText() {
    const G = A.G, c = G.corr, st = c.st, me = c.me, myName = st.n[me], opp = st.n[1 - me];
    if (st.r) return `♟ Partie beendet: ${st.w} (${st.r.replace('1/2-1/2', '½–½')}). Hier zum Nachspielen:`;
    if (st.m.length === 0) return `♟ ${myName} fordert dich zu einer Online-Schachpartie heraus! Du hast Weiß, ${tcLabel(st.t)} pro Zug. Tippen und losziehen:`;
    const last = G.moves[G.moves.length - 1];
    if (st.d === me) return `♟ ${myName} bietet dir Remis an, ${opp}. Annehmen oder einfach weiterziehen:`;
    return `♟ ${myName} hat ${last.san} gezogen. Du bist dran, ${opp}! (${tcLabel(st.t)} pro Zug)`;
  }
  function send() {
    const G = A.G; if (!G || !G.corr) return;
    const url = linkFor(G.corr.st), text = shareText();
    const full = text + '\n' + url;
    $('share-title').textContent = G.corr.st.r ? 'Ergebnis senden' : 'An ' + G.corr.st.n[1 - G.corr.me] + ' senden';
    $('share-sub').innerHTML = location.protocol === 'file:'
      ? '<span class="warn" style="display:block">Achtung: Das Spiel ist gerade als Datei geöffnet. Der Link funktioniert auf dem Handy erst, wenn das Spiel online liegt (siehe README → GitHub Pages).</span>'
      : 'Schick diesen Link an deinen Gegner:';
    $('share-url').value = full;
    const markSent = () => { G.corr.unsent = false; renderBar(); };
    $('share-copy').onclick = () => {
      const done = () => { A.toast('Kopiert – jetzt in WhatsApp einfügen.'); markSent(); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(full).then(done, () => { $('share-url').select(); document.execCommand('copy'); done(); });
      else { $('share-url').select(); document.execCommand('copy'); done(); }
    };
    $('share-wa').onclick = () => { window.open('https://wa.me/?text=' + encodeURIComponent(full), '_blank'); markSent(); };
    const nb = $('share-native');
    if (navigator.share) {
      nb.classList.remove('hidden');
      nb.onclick = () => navigator.share({ title: 'Schach: Benny vs. Maxi', text, url }).then(markSent, () => { });
    } else nb.classList.add('hidden');
    A.openDlg('dlg-share');
  }

  function resign() {
    const G = A.G, me = G.corr.me;
    if (!confirm('Wirklich aufgeben?')) return;
    if (G.corr.pending) { A.undoMoves(1); G.corr.pending = false; }
    A.endGame(me === 0 ? '0-1' : '1-0', G.corr.st.n[me] + ' hat aufgegeben');
  }
  function offerDraw() {
    const G = A.G; G.corr.st.d = G.corr.me;
    putRec({ st: G.corr.st, me: G.corr.me });
    renderBar(); send();
  }

  // ---------------- Hooks aus app.js ----------------
  A.hooks.corrAfterMove = () => { const G = A.G; if (!G.result) G.corr.pending = true; renderBar(); };
  A.hooks.corrEnded = (opts) => {
    const G = A.G, c = G.corr;
    if (opts.fromLink) { putRec({ st: c.st, me: c.me }); $('res-again').classList.add('hidden'); renderBar(); return; }
    commit();
    if (opts.timeout) { c.unsent = false; $('res-again').classList.add('hidden'); }
    renderBar();
  };
  A.hooks.corrSend = send;
  let lastTick = 0;
  A.hooks.corrTick = () => {
    const G = A.G, now = Date.now();
    if (now - lastTick < 1000) return;
    lastTick = now;
    A.renderClocks();
    const st = G.corr.st;
    if (st.t && now > deadline(st)) {
      const loser = stm(st);
      if (G.corr.pending) { A.undoMoves(1); G.corr.pending = false; }
      A.endGame(loser === 0 ? '0-1' : '1-0', 'Zeit abgelaufen (' + st.n[loser] + ')', { timeout: true });
    } else if (stm(st) === G.corr.me && !G.corr.pending && now - lastTick < 1500) {
      const el = $('corr-status'); if (el && /Du bist dran/.test(el.textContent)) el.innerHTML = el.innerHTML.replace(/Zeit: [^<]*/, 'Zeit: ' + esc(remainText(st)));
    }
  };
  A.hooks.corrClock = (el, c) => {
    const G = A.G, st = G.corr.st;
    if (G.result || stm(st) !== c) { el.textContent = '–'; el.className = 'clock corr none'; return; }
    const rem = st.t ? deadline(st) - Date.now() : null;
    el.textContent = st.t ? fmtRemain(rem) : 'am Zug';
    el.className = 'clock corr run' + (rem != null && rem < 3 * 3600000 ? ' low' : '');
  };
  A.hooks.showOnline = showOnline;

  // ---------------- Link empfangen ----------------
  function handleCode(code) {
    let st;
    try { st = decode(code); } catch (e) { A.toast('Der Link ist ungültig oder unvollständig.', 4000); return; }
    const store = load(), rec = store[st.i];
    if (rec) {
      const local = rec.st;
      const sameStart = st.m.slice(0, local.m.length).join(' ') === local.m.join(' ');
      if (st.m.length < local.m.length || (st.m.length === local.m.length && !st.r && local.r) || (st.m.length === local.m.length && st.r === local.r && st.d === local.d && sameStart)) {
        if (st.m.length < local.m.length) A.toast('Das ist ein älterer Link – du hast schon den neueren Stand.', 3500);
        openGame(st.i, {});
        return;
      }
      if (!sameStart) A.toast('Stand aus dem Link übernommen.', 3000);
      const newResult = !!st.r && !local.r;
      rec.st = st; putRec(rec);
      openGame(st.i, { animate: st.m.length > local.m.length, newResult });
      return;
    }
    // Neue Partie auf diesem Gerät: Wer bin ich?
    const suggest = st.r ? -1 : stm(st);
    $('who-text').textContent = `${st.n[0]} (Weiß) gegen ${st.n[1]} (Schwarz) · ${tcLabel(st.t)} pro Zug.`;
    const box = $('who-btns'); box.innerHTML = '';
    [0, 1].forEach(c => {
      const b = btn(`Ich bin ${st.n[c]} (${c === 0 ? 'Weiß' : 'Schwarz'})`, c === suggest ? 'primary' : '', () => {
        A.S.corrMe = st.n[c]; A.saveSettings();
        putRec({ st, me: c });
        A.closeDlg();
        openGame(st.i, { animate: true, newResult: !!st.r });
      });
      box.appendChild(b);
    });
    A.openDlg('dlg-who');
  }
  function checkHash() {
    const m = /#fs=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, '', location.href.split('#')[0]);
    handleCode(m[1]);
  }
  window.addEventListener('hashchange', checkHash);

  $('corr-paste').onclick = () => { $('link-text').value = ''; A.openDlg('dlg-link'); setTimeout(() => $('link-text').focus(), 50); };
  $('link-go').onclick = () => {
    const m = /#fs=([A-Za-z0-9_-]+)/.exec($('link-text').value);
    if (!m) { A.toast('Darin ist kein Schach-Link.'); return; }
    A.closeDlg(); handleCode(m[1]);
  };

  // ---------------- Neue Partie ----------------
  A.makeSeg($('corr-tc'), TCS, A.S.corrTc, (v) => { A.S.corrTc = v; A.saveSettings(); });
  A.bindColorSeg($('corr-color'), 'corrColor');
  $('corr-me').value = A.S.corrMe; $('corr-opp').value = A.S.corrOpp;
  $('corr-start').onclick = () => {
    const meName = $('corr-me').value.trim() || 'Ich', oppName = $('corr-opp').value.trim() || 'Gegner';
    A.S.corrMe = meName; A.S.corrOpp = oppName; A.saveSettings();
    const me = A.pickColor(A.S.corrColor);
    const id = Math.random().toString(36).slice(2, 10);
    const st = { i: id, n: me === 0 ? [meName, oppName] : [oppName, meName], t: A.S.corrTc, s: nowSec(), m: [], ts: [], r: null, w: null, d: -1 };
    putRec({ st, me });
    openGame(id, {});
    if (me === 1) { A.G.corr.unsent = true; setTimeout(send, 300); }
  };

  // ---------------- Übersicht ----------------
  function showOnline() {
    A.stopEverything();
    renderList();
    A.showScreen('online');
  }
  function statusOf(rec) {
    const st = rec.st;
    if (st.r) return { k: 2, label: 'Beendet', cls: 'done' };
    if (st.t && Date.now() > deadline(st)) return { k: 2, label: 'Zeit abgelaufen', cls: 'done' };
    if (stm(st) === rec.me) return { k: 0, label: 'Du bist dran', cls: 'me' };
    return { k: 1, label: 'Wartet', cls: 'wait' };
  }
  function renderList() {
    const hint = $('corr-hosting-hint');
    if (location.protocol === 'file:') {
      hint.textContent = 'Hinweis: Das Spiel ist gerade als Datei geöffnet. Damit die Links auf dem Handy deines Gegners funktionieren, muss das Spiel online liegen (README → GitHub Pages). Zum Ausprobieren geht es trotzdem.';
      hint.classList.remove('hidden');
    } else hint.classList.add('hidden');
    const store = load();
    const recs = Object.values(store).map(r => ({ r, s: statusOf(r) }))
      .sort((a, b) => a.s.k - b.s.k || (b.r.st.ts.slice(-1)[0] || b.r.st.s) - (a.r.st.ts.slice(-1)[0] || a.r.st.s));
    const el = $('corr-list');
    if (!recs.length) { el.innerHTML = '<p class="sub">Noch keine Online-Partien. Fordere Maxi heraus!</p>'; return; }
    el.innerHTML = '';
    recs.forEach(({ r, s }) => {
      const st = r.st, opp = st.n[1 - r.me];
      const d = document.createElement('div');
      d.className = 'grow' + (s.k === 0 ? ' myturn' : '');
      const info = st.r ? `${st.w} · ${st.r.replace('1/2-1/2', '½–½')}` : (st.t ? (s.k === 0 ? 'Deine Zeit: ' : opp + ' hat noch ') + remainText(st) : 'ohne Zeitlimit');
      d.innerHTML = `<div class="gm"><div class="gt">gegen ${esc(opp)} <span class="small sub">(${r.me === 0 ? 'du Weiß' : 'du Schwarz'})</span></div>
        <div class="gd">${Math.ceil(st.m.length / 2)} Züge · ${tcLabel(st.t)} pro Zug · ${esc(info)}</div></div><span class="st ${s.cls}">${s.label}</span>`;
      const o = btn('Öffnen', 'primary', () => openGame(st.i, {}));
      const del = btn('🗑', '', () => { if (!confirm('Partie von diesem Gerät löschen? (Beim Gegner bleibt sie.)')) return; const x = load(); delete x[st.i]; save(x); renderList(); updateBadge(); });
      d.append(o, del);
      el.appendChild(d);
    });
  }
  function updateBadge() {
    const n = Object.values(load()).filter(r => statusOf(r).k === 0).length;
    const b = $('online-badge');
    b.textContent = n === 1 ? '♞ Du bist in 1 Online-Partie dran' : `♞ Du bist in ${n} Online-Partien dran`;
    b.classList.toggle('hidden', !n);
    b.onclick = showOnline;
  }
  setInterval(updateBadge, 60000);
  updateBadge();
  checkHash();

  window.Online = { encode, decode, linkFor, handleCode, load }; // für Tests
})();
