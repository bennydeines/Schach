/* ============================================================
   App: Spielmodi, Uhr, Bots, Kommentare, Analysezentrum, Editor
   Online-Fernschach liegt in js/online.js (nutzt window.App)
   ============================================================ */
(function () {
  'use strict';
  const Core = ChessCore();
  const Book = OpeningBook(Core);
  const Comm = Commentator();
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const START = Core.START_FEN;
  const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
  const hooks = {};   // wird von online.js befüllt

  // ---------------- Einstellungen ----------------
  const SKEY = 'bvm_settings_v1';
  const S = Object.assign({
    sound: true, comments: true, evalPlay: false, dots: true, reviewTime: 900,
    botName: 'Maxi', botElo: 1200, botTc: 300000, botColor: 'r',
    legKey: 'carlsen', legTc: 300000, legColor: 'r',
    p2White: 'Benny', p2Black: 'Maxi', p2Tc: 600000, p2Flip: false,
    corrMe: 'Benny', corrOpp: 'Maxi', corrColor: 'w', corrTc: 86400000,
  }, JSON.parse(localStorage.getItem(SKEY) || '{}'));
  const saveSettings = () => localStorage.setItem(SKEY, JSON.stringify(S));

  // ---------------- Engines ----------------
  const E = {
    play: new BennyHost(),
    comment: new BennyHost(),
    analysisBenny: new BennyHost(),
    sf: null,
  };
  const analysisHost = () => E.sf || E.analysisBenny;
  function updateEnginePill() {
    const pill = $('engine-pill');
    if (E.sf) { pill.textContent = 'Engine: ' + E.sf.name; pill.classList.add('ok'); }
    else { pill.textContent = 'Engine: Benny-Engine (eingebaut)'; pill.classList.remove('ok'); }
    $('engine-info').innerHTML = E.sf
      ? `Analyse & starke Bots: <b>${E.sf.name}</b>. Bots bis Elo 1800 nutzen die Benny-Engine (menschlichere Fehler).`
      : 'Aktiv: <b>Benny-Engine</b> (eingebaut, offline). Für Großmeister-Niveau Stockfish einbinden – siehe README.';
    $('elo').max = E.sf ? 3200 : 2400;
    updateEloLabel();
  }
  StockfishHost.create(20000).then((h) => { if (h) { E.sf = h; console.log('Stockfish geladen:', h.name); } updateEnginePill(); });

  // ---------------- Sound ----------------
  let AC = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
  function click(vol, dur, freq) {
    const a = ac(); if (!a || !S.sound) return;
    const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    const g = a.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(a.destination); src.start();
  }
  function tone(freq, dur, vol, delay) {
    const a = ac(); if (!a || !S.sound) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (delay || 0);
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  }
  const SND = {
    move: () => click(1.2, .07, 1700),
    capture: () => { click(1.6, .1, 1100); click(.8, .05, 2600); },
    check: () => { click(1.2, .07, 1700); tone(988, .12, .12, .02); },
    castle: () => { click(1.1, .06, 1700); setTimeout(() => click(1.0, .06, 1500), 90); },
    end: () => { tone(523, .18, .14); tone(659, .18, .14, .15); tone(784, .3, .14, .3); },
    low: () => tone(1320, .07, .08),
  };
  document.addEventListener('pointerdown', () => ac(), { once: true });

  // ---------------- Hilfsfunktionen ----------------
  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms || 2600);
  }
  function fmtClock(ms) {
    if (ms == null) return '--:--';
    ms = Math.max(0, ms);
    const s = ms / 1000;
    if (s < 10) return '0:0' + s.toFixed(1);
    const m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + String(r).padStart(2, '0');
  }
  const lineCp = (l) => l.mate != null ? (l.mate > 0 ? 10000 - l.mate * 10 : -10000 - l.mate * 10) : l.score;
  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-3000, Math.min(3000, cp)))) - 1);
  function fmtEval(whiteCp, mateWhite) {
    if (mateWhite != null) return (mateWhite > 0 ? '#' : '#-') + Math.abs(mateWhite);
    const v = whiteCp / 100;
    if (Math.abs(v) < 0.05) return '0.0';
    if (Math.abs(v) >= 10) return (v > 0 ? '+' : '') + v.toFixed(0);
    return (v > 0 ? '+' : '') + v.toFixed(1);
  }
  function figSan(san) { return san.replace(/^([KQRBN])/, (m) => FIG[m]).replace(/=([QRBN])/, (_, p) => '=' + FIG[p]); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function eloLevel(elo, max) {
    if (elo >= max) return 'Maximum';
    if (elo < 700) return 'Anfänger';
    if (elo < 1100) return 'Hobby';
    if (elo < 1500) return 'Fortgeschritten';
    if (elo < 1900) return 'Vereinsspieler';
    if (elo < 2200) return 'Experte';
    if (elo < 2500) return 'Meister';
    if (elo < 2750) return 'Großmeister';
    return 'Weltklasse';
  }
  function botNameFor(elo, max) {
    if (elo >= max) return 'Benny Ultra';
    if (elo < 700) return 'Mini-Benny';
    if (elo < 1100) return 'Benny (müde)';
    if (elo < 1500) return 'Benny-Bot';
    if (elo < 1900) return 'Benny (konzentriert)';
    if (elo < 2200) return 'Benny (mit Kaffee)';
    return 'Benny Turbo';
  }

  const TCS = [{ l: '1 min', ms: 60000 }, { l: '3 min', ms: 180000 }, { l: '5 min', ms: 300000 }, { l: '10 min', ms: 600000 }, { l: '∞ Ohne Uhr', ms: 0 }];
  const LEGENDS = [
    { key: 'carlsen', name: 'Magnus-Bot', after: 'Magnus Carlsen', color: '#3b82f6', init: 'MC', desc: 'Universell, presst aus Mini-Vorteilen Endspielsiege', style: { aggr: 1.0, mobility: 1.1, contempt: 30, endgame: 1.35 }, speed: 1, sfElo: 3100 },
    { key: 'kasparov', name: 'Garry-Bot', after: 'Garry Kasparov', color: '#ef4444', init: 'GK', desc: 'Dynamisch und aggressiv, liebt den Königsangriff', style: { aggr: 1.7, mobility: 1.2, contempt: 40 }, speed: 1, sfElo: 3000 },
    { key: 'fischer', name: 'Bobby-Bot', after: 'Bobby Fischer', color: '#10b981', init: 'BF', desc: 'Klar und präzise, spielt fast immer 1.e4', style: { aggr: 1.2, mobility: 1.15, contempt: 35 }, speed: 1, sfElo: 2950 },
    { key: 'nakamura', name: 'Hikaru-Bot', after: 'Hikaru Nakamura', color: '#f59e0b', init: 'HN', desc: 'Blitz-Monster: zieht extrem schnell, taktisch scharf', style: { aggr: 1.4, mobility: 1.0, contempt: 45 }, speed: 0.4, sfElo: 3000 },
    { key: 'karpov', name: 'Anatoly-Bot', after: 'Anatoly Karpov', color: '#8b5cf6', init: 'AK', desc: 'Positionell, schnürt dich langsam ein', style: { aggr: 0.8, mobility: 1.3, contempt: 20, endgame: 1.2 }, speed: 1, sfElo: 2950 },
  ];

  // ---------------- Board ----------------
  const board = new BoardView($('board'));
  board.showDots = S.dots;

  // ---------------- Spielzustand ----------------
  let G = null;
  let gameSeq = 0;
  function newGameState(o) {
    const g = Object.assign({
      id: ++gameSeq, mode: 'analysis', startFen: START, moves: [], view: 0,
      names: { w: 'Weiß', b: 'Schwarz' }, human: [true, true], bot: null,
      tc: 0, clock: [0, 0], turnStart: 0, running: false, result: null, reason: '',
      evals: [], mates: [], said: {}, botToken: 0, review: null, backup: null, autoFlip: false,
      thinkStart: performance.now(),
    }, o);
    g.pos = Core.Position.fromFen(g.startFen);
    g.startSide = g.pos.side;
    return g;
  }
  const ucis = (n) => G.moves.slice(0, n == null ? G.moves.length : n).map(m => m.uci);
  const fenAt = (k) => k === 0 ? G.startFen : G.moves[k - 1].fen;
  const sideAt = (k) => (G.startSide + k) % 2;
  const posAt = (k) => { const p = Core.Position.fromFen(G.startFen); for (let i = 0; i < k; i++) p.makeUci(G.moves[i].uci); return p; };
  const isPlayMode = () => G && (G.mode === 'bot' || G.mode === 'legend' || G.mode === '2p' || G.mode === 'corr');
  const isBotTurn = () => isPlayMode() && !!G.bot && !G.result && !G.human[G.pos.side];
  const nameOf = (c) => c === 0 ? G.names.w : G.names.b;

  // ---------------- Screens & Dialoge ----------------
  function showScreen(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $('screen-' + name).classList.add('active');
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === name));
    window.scrollTo(0, 0);
  }
  function openDlg(id) { closeDlg(); $('overlay').classList.remove('hidden'); $(id).classList.remove('hidden'); }
  function closeDlg() { document.querySelectorAll('.dialog').forEach(d => d.classList.add('hidden')); $('overlay').classList.add('hidden'); }
  document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openDlg(b.dataset.open)));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeDlg));
  $('overlay').addEventListener('click', () => {
    const locked = ['dlg-promo', 'dlg-result', 'dlg-who'].some(id => !$(id).classList.contains('hidden'));
    if (!locked) closeDlg();
  });
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
    const go = b.dataset.go;
    if (go === 'analysis') enterAnalysis(isPlayMode() && G.result ? 'keep' : (G && G.mode === 'analysis' ? 'keep' : 'new'));
    else if (go === 'games') { renderGames(); showScreen('games'); }
    else if (go === 'online') { if (hooks.showOnline) hooks.showOnline(); }
    else showScreen(go);
  }));

  function makeSeg(el, items, value, onChange) {
    el.innerHTML = '';
    items.forEach(it => {
      const b = document.createElement('button');
      b.textContent = it.l; b.dataset.v = it.ms;
      if (it.ms === value) b.classList.add('on');
      b.onclick = () => { el.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); onChange(it.ms); };
      el.appendChild(b);
    });
  }
  function bindColorSeg(el, key) {
    el.querySelectorAll('button').forEach(b => {
      b.classList.toggle('on', b.dataset.v === S[key]);
      b.onclick = () => { el.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); S[key] = b.dataset.v; saveSettings(); };
    });
  }
  const pickColor = (v) => v === 'w' ? 0 : v === 'b' ? 1 : (Math.random() < .5 ? 0 : 1);

  // Bot-Dialog
  makeSeg($('bot-tc'), TCS, S.botTc, (v) => { S.botTc = v; saveSettings(); });
  bindColorSeg($('bot-color'), 'botColor');
  $('bot-name').value = S.botName;
  $('elo').value = S.botElo;
  function updateEloLabel() {
    const max = +$('elo').max, v = +$('elo').value;
    $('elo-val').textContent = v >= max ? 'Max' : v;
    $('elo-label').textContent = eloLevel(v, max) + ' · ' + botNameFor(v, max);
  }
  $('elo').addEventListener('input', () => { S.botElo = +$('elo').value; saveSettings(); updateEloLabel(); });
  $('bot-start').onclick = () => {
    S.botName = $('bot-name').value.trim() || 'Maxi'; saveSettings();
    const max = +$('elo').max, elo = +$('elo').value;
    startGame({
      mode: 'bot', tc: S.botTc, humanColor: pickColor(S.botColor),
      bot: { elo: elo >= max ? 0 : elo, label: eloLevel(elo, max), name: botNameFor(elo, max), init: 'B' },
      human: S.botName,
    });
  };

  // Legenden-Dialog
  function renderLegends() {
    const grid = $('legend-grid'); grid.innerHTML = '';
    LEGENDS.forEach(L => {
      const d = document.createElement('div');
      d.className = 'legend' + (S.legKey === L.key ? ' on' : '');
      d.innerHTML = `<div class="lav" style="background:${L.color}">${L.init}</div><div class="ln">${L.name}</div><div class="ls">Stil: ${L.after}<br>${L.desc}</div>`;
      d.onclick = () => { S.legKey = L.key; saveSettings(); renderLegends(); };
      grid.appendChild(d);
    });
  }
  renderLegends();
  makeSeg($('leg-tc'), TCS, S.legTc, (v) => { S.legTc = v; saveSettings(); });
  bindColorSeg($('leg-color'), 'legColor');
  $('leg-name').value = S.botName;
  $('leg-start').onclick = () => {
    S.botName = $('leg-name').value.trim() || 'Maxi'; saveSettings();
    const L = LEGENDS.find(x => x.key === S.legKey) || LEGENDS[0];
    startGame({ mode: 'legend', tc: S.legTc, humanColor: pickColor(S.legColor), bot: { legend: L, name: L.name, label: 'Stil: ' + L.after, init: L.init, color: L.color }, human: S.botName });
  };

  // 2-Spieler-Dialog
  $('p2-white').value = S.p2White; $('p2-black').value = S.p2Black; $('p2-autoflip').checked = S.p2Flip;
  makeSeg($('p2-tc'), TCS, S.p2Tc, (v) => { S.p2Tc = v; saveSettings(); });
  $('p2-swap').onclick = () => { const a = $('p2-white').value; $('p2-white').value = $('p2-black').value; $('p2-black').value = a; };
  $('p2-start').onclick = () => {
    S.p2White = $('p2-white').value.trim() || 'Weiß'; S.p2Black = $('p2-black').value.trim() || 'Schwarz'; S.p2Flip = $('p2-autoflip').checked; saveSettings();
    startGame({ mode: '2p', tc: S.p2Tc, names: { w: S.p2White, b: S.p2Black }, autoFlip: S.p2Flip });
  };

  // Einstellungen
  $('set-sound').checked = S.sound; $('set-comments').checked = S.comments; $('set-evalplay').checked = S.evalPlay; $('set-dots').checked = S.dots;
  $('set-reviewtime').value = String(S.reviewTime);
  $('set-sound').onchange = (e) => { S.sound = e.target.checked; saveSettings(); };
  $('set-comments').onchange = (e) => { S.comments = e.target.checked; saveSettings(); };
  $('set-evalplay').onchange = (e) => { S.evalPlay = e.target.checked; saveSettings(); updateEvalBarVisibility(); };
  $('set-dots').onchange = (e) => { S.dots = e.target.checked; board.showDots = S.dots; saveSettings(); };
  $('set-reviewtime').onchange = (e) => { S.reviewTime = +e.target.value; saveSettings(); };

  // ---------------- Spiel starten ----------------
  function stopEverything() {
    if (G) { G.botToken++; G.running = false; }
    E.play.cancel(); E.comment.cancel(); analysisHost().cancel();
    stopReview();
  }

  function startGame(o) {
    stopEverything();
    closeDlg();
    const startFen = o.startFen || START;
    let names, human = [true, true];
    if (o.mode === '2p') names = o.names;
    else {
      const hc = o.humanColor;
      human = [hc === 0, hc === 1];
      names = hc === 0 ? { w: o.human, b: o.bot.name } : { w: o.bot.name, b: o.human };
    }
    G = newGameState({ mode: o.mode, startFen, names, human, bot: o.bot || null, tc: o.tc || 0, autoFlip: !!o.autoFlip, setup: o });
    G.clock = [G.tc, G.tc];
    G.running = true;
    G.turnStart = performance.now();
    G.thinkStart = performance.now();
    showScreen('game');
    setPanelMode('play');
    const flip = o.mode === '2p' ? (o.autoFlip && G.pos.side === 1) : human[1] && !human[0];
    board.setFlipped(flip);
    renderAll(false);
    const humanName = o.mode === '2p' ? names.w : o.human;
    const kind = o.mode === '2p' ? 'start2p' : o.mode === 'legend' ? 'startLegend' : 'startBot';
    showComment(Comm.say(kind, { P: humanName, B: o.bot ? o.bot.name : '', O: names.b }, { force: true }));
    requestCommentEval();
    maybeBotMove();
  }

  // ---------------- Rendering ----------------
  function setPanelMode(m) {
    $('play-panel').classList.toggle('hidden', m !== 'play');
    $('analysis-panel').classList.toggle('hidden', m !== 'analysis');
    $('editor-bar').classList.add('hidden');
    document.documentElement.classList.remove('editing');
    board.editor = false;
    const corr = G && G.mode === 'corr';
    $('corr-bar').classList.toggle('hidden', !corr);
    $('play-actions').classList.toggle('hidden', corr);
    updateEvalBarVisibility();
  }
  function updateEvalBarVisibility() {
    const show = G && (G.mode === 'analysis' || (S.evalPlay && isPlayMode() && G.mode !== 'corr') || (isPlayMode() && G.result));
    $('evalbar').classList.toggle('off', !show);
  }

  function renderAll(animate, move) {
    const k = G.view;
    const pos = posAt(k);
    board.sync(pos.b, move, animate);
    if (k > 0) { const m = G.moves[k - 1]; board.setLast(Core.nameToSq(m.uci.slice(0, 2)), Core.nameToSq(m.uci.slice(2, 4))); }
    else board.setLast(-1);
    board.setCheck(pos.inCheck() ? pos.kings[pos.side] : -1);
    board.select(-1);
    renderMoveList();
    renderPlayers();
    renderOpening();
    if (G.mode === 'analysis') { renderReviewMarks(); startLiveAnalysis(); renderEvalGraph(); }
    else { board.setArrows([]); board.setBadge(-1); updateEvalFromCache(); }
  }

  function renderOpening() {
    const name = G.startFen === START ? Book.nameFor(ucis(G.view)) : null;
    const el = G.mode === 'analysis' ? $('an-opening') : $('opening-name');
    el.textContent = name ? '📖 ' + name : '\u00a0';
  }

  const CLS = {
    best: { t: '★', c: '#22a06b', n: 'Bester Zug' }, excellent: { t: '!', c: '#3fb27f', n: 'Exzellent' }, good: { t: '✓', c: '#7fae5c', n: 'Gut' },
    book: { t: '📖', c: '#a27a4b', n: 'Buchzug' }, inaccuracy: { t: '?!', c: '#e6b422', n: 'Ungenauigkeit' }, mistake: { t: '?', c: '#e58a2b', n: 'Fehler' },
    blunder: { t: '??', c: '#e04848', n: 'Patzer' },
  };

  function renderMoveList() {
    const el = G.mode === 'analysis' ? $('an-movelist') : $('movelist');
    let html = '';
    const startNo = Core.Position.fromFen(G.startFen).full;
    if (G.startSide === 1 && G.moves.length) { html += `<div class="mn">${startNo}.</div><div class="mv">…</div>`; }
    for (let i = 0; i < G.moves.length; i++) {
      const color = sideAt(i);
      if (color === 0) html += `<div class="mn">${startNo + Math.floor((i + G.startSide) / 2)}.</div>`;
      const cls = G.review && G.review.cls[i + 1];
      const badge = cls && cls !== 'good' && cls !== 'excellent' ? `<span class="cls" style="background:${CLS[cls].c}">${CLS[cls].t}</span>` : '';
      html += `<div class="mv${G.view === i + 1 ? ' cur' : ''}" data-k="${i + 1}">${esc(figSan(G.moves[i].san))}${badge}</div>`;
    }
    el.innerHTML = html;
    el.querySelectorAll('.mv[data-k]').forEach(d => d.onclick = () => goTo(+d.dataset.k));
    const cur = el.querySelector('.mv.cur');
    if (cur) { const top = cur.offsetTop - el.offsetTop; if (top < el.scrollTop || top > el.scrollTop + el.clientHeight - 30) el.scrollTop = top - el.clientHeight / 2; }
    else if (G.view === G.moves.length) el.scrollTop = el.scrollHeight;
  }

  function renderPlayers() {
    if (G.mode === 'analysis') return;
    const bottomColor = board.flipped ? 1 : 0, topColor = 1 - bottomColor;
    [['top', topColor], ['bottom', bottomColor]].forEach(([slot, c]) => {
      const isBot = !G.human[c] && G.bot;
      $('name-' + slot).textContent = (c === 0 ? '♔ ' : '♚ ') + nameOf(c);
      let sub = c === 0 ? 'Weiß' : 'Schwarz';
      if (isBot) sub = G.bot.label + (E.sf && useSfForBot() ? ' · Stockfish' : '');
      if (G.mode === 'corr') sub += G.human[c] ? ' · Du' : ' · Online';
      $('sub-' + slot).textContent = sub;
      const av = $('av-' + slot);
      if (isBot) { av.textContent = G.bot.init; av.style.background = G.bot.color || '#5b4bb7'; }
      else { av.textContent = nameOf(c).slice(0, 1).toUpperCase(); av.style.background = c === 0 ? '#7b8bb8' : '#34406a'; }
      $('card-' + slot).classList.toggle('turn', !G.result && G.pos.side === c);
    });
    renderClocks();
  }
  function liveClock(c) {
    if (!G.tc) return null;
    let v = G.clock[c];
    if (G.running && !G.result && G.pos.side === c && G.moves.length >= 2) v -= performance.now() - G.turnStart;
    return v;
  }
  function renderClocks() {
    if (!G || G.mode === 'analysis') return;
    const bottomColor = board.flipped ? 1 : 0;
    [['top', 1 - bottomColor], ['bottom', bottomColor]].forEach(([slot, c]) => {
      const el = $('clock-' + slot);
      if (G.mode === 'corr' && hooks.corrClock) { hooks.corrClock(el, c); return; }
      if (!G.tc) { el.textContent = '∞'; el.className = 'clock none'; return; }
      const v = liveClock(c);
      el.textContent = fmtClock(v);
      el.className = 'clock' + (!G.result && G.pos.side === c && G.moves.length >= 2 ? ' run' : '') + (v < Math.min(20000, G.tc * .1) ? ' low' : '');
    });
  }

  // ---------------- Uhr-Tick ----------------
  setInterval(() => {
    if (!G || !isPlayMode() || G.result) return;
    if (G.mode === 'corr') { if (hooks.corrTick) hooks.corrTick(); return; }
    renderClocks();
    const c = G.pos.side;
    if (G.tc && G.moves.length >= 2) {
      const v = liveClock(c);
      if (v <= 0) {
        G.clock[c] = 0;
        const opp = 1 - c;
        const canWin = hasMatingMaterial(G.pos, opp);
        endGame(canWin ? (opp === 0 ? '1-0' : '0-1') : '1/2-1/2', canWin ? 'Zeit abgelaufen' : 'Zeit abgelaufen, aber kein Mattmaterial');
        return;
      }
      if (G.human[c] && v < Math.max(8000, G.tc * .1) && !G.said['low' + c]) {
        G.said['low' + c] = true; SND.low();
        sayEvent('timeLow', { P: nameOf(c), O: nameOf(1 - c) }, { force: true });
      }
    }
    if (G.human[c] && !G.said['think' + G.moves.length] && performance.now() - G.thinkStart > (G.tc ? Math.max(25000, G.tc * .12) : 45000)) {
      G.said['think' + G.moves.length] = true;
      sayEvent('longThink', { P: nameOf(c), O: nameOf(1 - c) }, { chance: 1 });
    }
  }, 100);

  function hasMatingMaterial(pos, color) {
    let minors = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = pos.b[sq]; if (!p || (p >> 3) !== color) continue;
      const t = p & 7;
      if (t === 1 || t === 4 || t === 5) return true;
      if (t === 2 || t === 3) minors++;
    }
    return minors >= 2;
  }

  // ---------------- Züge ----------------
  board.canPick = (sq) => {
    if (!G || board.editor) return false;
    const pos = posAt(G.view);
    const p = pos.b[sq];
    if (!p || (p >> 3) !== pos.side) return false;
    if (isPlayMode()) {
      if (G.result) return false;
      if (G.view !== G.moves.length) { goTo(G.moves.length); return false; }
      return G.human[pos.side];
    }
    return true;
  };
  board.legalTargets = (from) => {
    const pos = posAt(G.view);
    const seen = new Set(), res = [];
    for (const m of pos.legalMoves()) {
      if (Core.mFrom(m) !== from) continue;
      const to = Core.mTo(m);
      if (seen.has(to)) continue; seen.add(to);
      res.push({ to, cap: !!(Core.mFlags(m) & 1) });
    }
    return res;
  };
  board.onUserMove = async (from, to, dragged) => {
    const pos = posAt(G.view);
    let cands = pos.legalMoves().filter(m => Core.mFrom(m) === from && Core.mTo(m) === to);
    if (!cands.length) return;
    let m = cands[0];
    if (cands.length > 1) {
      const t = await askPromotion(pos.side);
      if (!t) { renderAll(false); return; }
      m = cands.find(x => Core.mPromo(x) === t) || cands[0];
    }
    const uci = Core.moveToUci(m);
    if (G.mode === 'analysis') analysisMove(uci, dragged);
    else {
      const ok = applyMove(uci, { dragged });
      if (ok && G.mode === 'corr' && hooks.corrAfterMove) hooks.corrAfterMove();
    }
  };

  function askPromotion(color) {
    return new Promise((resolve) => {
      const row = $('promo-row'); row.innerHTML = '';
      [5, 4, 3, 2].forEach(t => {
        const b = document.createElement('button');
        b.innerHTML = pieceSvg(t | (color << 3));
        b.onclick = () => { $('overlay').onclick = null; closeDlg(); resolve(t); };
        row.appendChild(b);
      });
      openDlg('dlg-promo');
      $('overlay').onclick = () => { closeDlg(); $('overlay').onclick = null; resolve(0); };
    });
  }

  function moveInfo(pos, m) {
    const from = Core.mFrom(m), to = Core.mTo(m), flags = Core.mFlags(m);
    const captured = (flags & 2) ? 1 : (pos.b[to] & 7);
    return { from, to, flags, promo: Core.mPromo(m), captured, piece: pos.b[from] & 7, color: pos.side };
  }

  function playSound(info, pos) {
    if (pos.inCheck()) SND.check();
    else if (info.flags & 4) SND.castle();
    else if (info.flags & 1) SND.capture();
    else SND.move();
  }

  function applyMove(uci, meta) {
    meta = meta || {};
    if (!G || G.result) return false;
    const pos = G.pos;
    const m = pos.moveFromUci(uci);
    if (!m) { console.warn('Illegaler Zug', uci); return false; }
    const info = moveInfo(pos, m);
    const san = pos.toSan(m);
    const now = performance.now();
    if (G.tc && G.moves.length >= 2) G.clock[pos.side] -= now - G.turnStart;
    G.turnStart = now; G.thinkStart = now;
    pos.make(m);
    G.moves.push({ uci, san, fen: pos.fen(), color: info.color, clock: G.tc ? G.clock[info.color] : null });
    const wasLive = G.view === G.moves.length - 1;
    G.view = G.moves.length;
    renderAll(wasLive && !meta.dragged, info);
    playSound(info, pos);

    const mover = info.color, vars = { P: nameOf(mover), O: nameOf(1 - mover), B: G.bot ? G.bot.name : '', N: Math.ceil(G.moves.length / 2) };
    if (info.captured === 5) sayEvent('queenLost', { P: nameOf(1 - mover), O: nameOf(mover), N: Math.ceil(G.moves.length / 2) }, { chance: .8 });
    else if (info.promo) sayEvent('promotion', vars, { chance: .6 });
    else if (pos.inCheck()) sayEvent('check', vars, { chance: .12 });
    else if ((info.flags & 4) && G.human[mover]) sayEvent('castle', vars, { chance: .15 });

    const st = pos.status();
    if (st) {
      const reasons = { checkmate: 'Schachmatt', stalemate: 'Patt', insufficient: 'Zu wenig Material', fifty: '50-Züge-Regel', threefold: 'Dreifache Wiederholung' };
      const res = st === 'checkmate' ? (mover === 0 ? '1-0' : '0-1') : '1/2-1/2';
      endGame(res, reasons[st]);
      return true;
    }
    requestCommentEval();
    if (G.mode === '2p' && G.autoFlip) setTimeout(() => { if (G && !G.result) { board.setFlipped(G.pos.side === 1); renderPlayers(); } }, 250);
    maybeBotMove();
    return true;
  }

  // ---------------- Bot ----------------
  function useSfForBot() {
    if (!E.sf || !G || !G.bot) return false;
    if (G.bot.legend) return true;
    return !G.bot.elo || G.bot.elo >= 1900;
  }
  function botThinkMs() {
    const L = G.bot.legend;
    const speed = L ? L.speed : 1;
    if (!G.tc) {
      const e = G.bot.elo || 3000;
      return (e < 1000 ? 500 : e < 1600 ? 900 : e < 2000 ? 1500 : 2500) * speed;
    }
    const c = G.pos.side, rem = liveClock(c);
    const movesLeft = Math.max(15, 40 - G.moves.length / 2);
    let t = rem / movesLeft;
    if (rem < 15000) t = Math.min(t, rem / 30);
    t = Math.min(t, rem * 0.1) * speed;
    return Math.max(50, t);
  }
  function humanDelay(thinkMs) {
    const L = G.bot.legend;
    let base = G.tc ? G.tc / 60000 : 1.2;
    let d = (0.15 + Math.random() * 0.45) * 1000 * Math.min(base, 4);
    if (L) d *= L.speed;
    if (G.tc) d = Math.min(d, thinkMs * 1.2, liveClock(G.pos.side) * 0.05);
    return Math.max(120, d);
  }
  function bookDepth() {
    if (G.bot.legend) return 24;
    const e = G.bot.elo || 3000;
    return e < 700 ? 2 : e < 1100 ? 4 : e < 1500 ? 8 : e < 1900 ? 12 : 20;
  }
  async function maybeBotMove() {
    if (!isBotTurn()) return;
    const token = ++G.botToken, gid = G.id;
    const t0 = performance.now();
    const thinkMs = botThinkMs();
    let uci = null;
    if (G.startFen === START && G.moves.length < bookDepth()) {
      uci = Book.bookMove(ucis(), G.bot.legend ? G.bot.legend.key : null);
    }
    if (!uci) {
      let res;
      if (useSfForBot()) {
        const elo = G.bot.legend ? G.bot.legend.sfElo : G.bot.elo;
        res = await E.sf.search(G.startFen, ucis(), { timeMs: thinkMs, sfElo: elo || 0 });
      } else {
        const opts = { timeMs: thinkMs, elo: G.bot.elo || 0 };
        if (G.bot.legend) opts.style = G.bot.legend.style;
        res = await E.play.search(G.startFen, ucis(), opts);
      }
      if (!G || G.id !== gid || token !== G.botToken || G.result) return;
      if (!res || !res.bestmove) { const lm = G.pos.legalMoves(); if (!lm.length) return; uci = Core.moveToUci(lm[0]); }
      else uci = res.bestmove;
    }
    const elapsed = performance.now() - t0, want = humanDelay(thinkMs);
    if (elapsed < want) await sleep(want - elapsed);
    if (!G || G.id !== gid || token !== G.botToken || G.result) return;
    applyMove(uci, { byBot: true });
  }

  // ---------------- Kommentare ----------------
  function showComment(text) {
    if (!text) return;
    $('comment-text').textContent = text;
    const b = document.querySelector('.c-bubble');
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }
  function sayEvent(kind, vars, opts) {
    if (!S.comments && !(opts && opts.always)) return;
    const t = Comm.say(kind, vars, opts);
    if (t) showComment(t);
  }
  function evalPosition(k) {
    const gid = G.id;
    return E.comment.search(G.startFen, ucis(k), { timeMs: 350 }).then(res => {
      if (!res || !G || G.id !== gid || !res.lines || !res.lines[0]) return false;
      const l = res.lines[0], stm = sideAt(k), cp = lineCp(l);
      G.evals[k] = stm === 0 ? cp : -cp;
      G.mates[k] = l.mate != null ? (stm === 0 ? l.mate : -l.mate) : null;
      return true;
    });
  }
  function requestCommentEval() {
    if (!G || !isPlayMode()) return;
    const k = G.moves.length;
    evalPosition(k).then(ok => { if (ok) { updateEvalFromCache(); reactToEval(k); } });
  }
  function reactToEval(k) {
    if (k < 1 || G.evals[k - 1] == null || G.evals[k] == null || G.result) return;
    const mover = G.moves[k - 1].color, sg = mover === 0 ? 1 : -1;
    const before = winPct(sg * G.evals[k - 1]), after = winPct(sg * G.evals[k]);
    const drop = before - after;
    const vars = { P: nameOf(mover), O: nameOf(1 - mover), B: G.bot ? G.bot.name : '' };
    const humanLike = G.human[mover] || G.mode === 'corr';
    if (humanLike) {
      if (drop >= 20) {
        const isBenny = (G.mode === '2p' || G.mode === 'corr') && /^benny$/i.test(nameOf(mover));
        sayEvent(isBenny ? 'blunderBenny' : 'blunder', vars, { chance: .9 });
      } else if (before >= 80 && drop >= 12) sayEvent('missedWin', vars, { chance: .7 });
      else if (drop >= 9) sayEvent('mistake', vars, { chance: .35 });
      else if (after - before >= 12) sayEvent('great', vars, { chance: .6 });
      const mt = G.mates[k];
      if (mt != null && Math.abs(mt) <= 3 && Math.sign(mt) === sg) sayEvent('mateSoon', vars, { chance: .5 });
    } else if (drop >= 20) {
      const hum = G.human[0] ? 0 : 1;
      sayEvent('botBlunder', { P: nameOf(hum), B: nameOf(mover), O: nameOf(mover) }, { chance: .6 });
    }
  }

  function updateEvalFromCache() {
    if (!G || G.mode === 'analysis') return;
    const v = G.evals[G.view];
    if (v == null) return;
    setEvalBar(v, G.mates[G.view]);
  }
  function setEvalBar(whiteCp, mateWhite) {
    const bar = $('evalbar');
    const pct = mateWhite != null ? (mateWhite > 0 ? 100 : 0) : winPct(whiteCp);
    $('evalbar-fill').style.height = pct + '%';
    $('evalbar-text').textContent = fmtEval(whiteCp, mateWhite);
    bar.classList.toggle('flipped', board.flipped);
    bar.classList.toggle('black-better', pct < 50);
  }

  // ---------------- Spielende ----------------
  function endGame(result, reason, opts) {
    opts = opts || {};
    if (!G || G.result) return;
    G.result = result; G.reason = reason; G.running = false; G.botToken++;
    E.play.cancel();
    if (E.sf && E.sf.busy && G.mode !== 'analysis') E.sf.cancel();
    SND.end();
    renderPlayers();
    updateEvalBarVisibility();
    saveGame();
    let title, icon = '♚', kind, vars = {};
    if (result === '1/2-1/2') { title = 'Remis'; icon = '½'; kind = 'draw'; }
    else {
      const winner = result === '1-0' ? 0 : 1;
      title = nameOf(winner) + ' gewinnt!';
      icon = winner === 0 ? '♔' : '♚';
      if (G.mode === '2p' || G.mode === 'corr') {
        const wn = nameOf(winner);
        kind = /^benny$/i.test(wn) ? 'win2pBenny' : /^maxi$/i.test(wn) ? 'win2pMaxi' : 'win2p';
        vars = { P: wn, O: nameOf(1 - winner) };
      } else {
        const hum = G.human[0] ? 0 : 1;
        kind = winner === hum ? 'winHuman' : 'winBot';
        vars = { P: nameOf(hum), B: G.bot.name, O: G.bot.name };
      }
    }
    const comment = S.comments ? Comm.say(kind, vars, { force: true }) : '';
    if (comment) showComment(comment);
    $('result-icon').textContent = icon;
    $('result-title').textContent = title;
    $('result-reason').textContent = reason + ' · ' + result.replace('1/2-1/2', '½–½');
    $('result-comment').textContent = comment || '';
    $('result-comment').classList.toggle('hidden', !comment);
    $('res-again').classList.remove('hidden');
    $('res-again').textContent = G.mode === 'corr' ? 'Ergebnis senden' : 'Revanche';
    if (G.mode === 'corr' && hooks.corrEnded) hooks.corrEnded(opts);
    setTimeout(() => openDlg('dlg-result'), opts.noDelay ? 0 : 450);
  }
  $('res-menu').onclick = () => { closeDlg(); if (G && G.mode === 'corr' && hooks.showOnline) hooks.showOnline(); else showScreen('menu'); };
  $('res-again').onclick = () => {
    closeDlg();
    if (G.mode === 'corr') { if (hooks.corrSend) hooks.corrSend(); return; }
    const o = Object.assign({}, G.setup);
    if (o.mode === '2p') o.names = { w: G.names.b, b: G.names.w };
    else o.humanColor = 1 - o.humanColor;
    startGame(o);
  };
  $('res-analyze').onclick = () => { closeDlg(); enterAnalysis('keep', true); };

  // ---------------- Spielaktionen ----------------
  $('btn-resign').onclick = () => {
    if (!isPlayMode() || G.result) return;
    let loser = G.pos.side;
    if (G.mode !== '2p') loser = G.human[0] ? 0 : 1;
    else if (!confirm(nameOf(loser) + ' gibt auf?')) return;
    if (G.mode !== '2p' && !confirm('Wirklich aufgeben?')) return;
    endGame(loser === 0 ? '0-1' : '1-0', nameOf(loser) + ' hat aufgegeben');
  };
  $('btn-draw').onclick = () => {
    if (!isPlayMode() || G.result) return;
    if (G.mode === '2p') {
      if (confirm(nameOf(1 - G.pos.side) + ', nimmst du das Remis an?')) endGame('1/2-1/2', 'Remis vereinbart');
      return;
    }
    const k = G.moves.length;
    const v = G.evals[k] != null ? G.evals[k] : 0;
    const botColor = G.human[0] ? 1 : 0;
    const botView = botColor === 0 ? v : -v;
    if (k >= 30 && botView < 40) endGame('1/2-1/2', 'Remis vereinbart');
    else {
      toast(G.bot.name + ' lehnt ab.');
      showComment(k < 30 ? 'Remis? Jetzt schon? Benny sagt: Weiterspielen!' : 'Benny meint: Der Bot steht besser und weiß das.');
    }
  };
  $('btn-undo').onclick = () => {
    if (!isPlayMode() || G.result || !G.moves.length || G.mode === 'corr') return;
    G.botToken++; E.play.cancel(); if (E.sf) E.sf.cancel();
    let n = 1;
    if (G.mode !== '2p') {
      n = 0; let k = G.moves.length;
      while (k > 0 && !G.human[G.moves[k - 1].color]) { k--; n++; }
      if (k > 0) { k--; n++; }
      if (!n) return;
    }
    undoMoves(n);
    showComment(['Zurücknehmen? Benny hat das gesehen.', 'Okay, okay. Einmal noch.', 'Benny notiert: Zug zurückgenommen.'][Math.floor(Math.random() * 3)]);
    maybeBotMove();
  };
  function undoMoves(n) {
    G.moves.splice(G.moves.length - n, n);
    G.pos = posAt(G.moves.length);
    G.evals.length = G.moves.length + 1; G.mates.length = G.moves.length + 1;
    G.view = G.moves.length;
    G.turnStart = performance.now(); G.thinkStart = performance.now();
    renderAll(false);
  }
  $('btn-flip').onclick = () => { board.setFlipped(!board.flipped); renderPlayers(); updateEvalFromCache(); };

  function goTo(k) {
    if (!G) return;
    k = Math.max(0, Math.min(G.moves.length, k));
    if (k === G.view) return;
    const forward = k === G.view + 1;
    const move = forward ? (() => { const p = posAt(G.view); return moveInfo(p, p.moveFromUci(G.moves[k - 1].uci)); })() : null;
    G.view = k;
    renderAll(forward, move);
    if (forward) { const p = posAt(k); playSound(move, p); }
  }
  $('nav-first').onclick = () => goTo(0);
  $('nav-prev').onclick = () => goTo(G.view - 1);
  $('nav-next').onclick = () => goTo(G.view + 1);
  $('nav-last').onclick = () => goTo(G.moves.length);
  $('an-first').onclick = () => goTo(0);
  $('an-prev').onclick = () => goTo(G.view - 1);
  $('an-next').onclick = () => goTo(G.view + 1);
  $('an-last').onclick = () => goTo(G.moves.length);
  $('an-flip').onclick = () => { board.setFlipped(!board.flipped); renderAll(false); };
  document.addEventListener('keydown', (e) => {
    if (!G || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || !$('screen-game').classList.contains('active')) return;
    if (e.key === 'ArrowLeft') { goTo(G.view - 1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { goTo(G.view + 1); e.preventDefault(); }
    else if (e.key === 'Home') goTo(0);
    else if (e.key === 'End') goTo(G.moves.length);
    else if (e.key === 'f') { board.setFlipped(!board.flipped); renderAll(false); }
  });

  // ---------------- Analysezentrum ----------------
  let liveOn = true;
  function enterAnalysis(how, autoReview) {
    stopEverything();
    if (how === 'new' || !G) {
      G = newGameState({ mode: 'analysis' });
      board.setFlipped(false);
    } else {
      G.mode = 'analysis';
      G.running = false;
      if (autoReview) G.view = 0;
    }
    showScreen('game');
    setPanelMode('analysis');
    $('review-summary').classList.toggle('hidden', !G.review);
    if (G.review) renderSummary();
    renderRestoreBtn();
    renderAll(false);
    if (autoReview && G.moves.length) runReview();
  }

  function analysisMove(uci, dragged) {
    const k = G.view;
    if (k < G.moves.length && G.moves[k].uci === uci) { goTo(k + 1); return; }
    if (k < G.moves.length) {
      if (!G.backup) G.backup = { moves: G.moves.slice(), review: G.review, result: G.result };
      G.moves = G.moves.slice(0, k);
      G.review = null;
      $('review-summary').classList.add('hidden');
      toast('Variante gestartet – „Partie wiederherstellen“ bringt die Originalpartie zurück.');
      renderRestoreBtn();
    }
    const pos = posAt(k);
    const m = pos.moveFromUci(uci);
    const info = moveInfo(pos, m);
    const san = pos.toSan(m);
    pos.make(m);
    G.moves.push({ uci, san, fen: pos.fen(), color: info.color });
    G.view = G.moves.length;
    G.pos = pos;
    renderAll(!dragged, info);
    playSound(info, pos);
  }
  function renderRestoreBtn() {
    let b = $('an-restore');
    if (G.backup && !b) {
      b = document.createElement('button'); b.id = 'an-restore'; b.textContent = '↩ Partie wiederherstellen';
      b.onclick = () => {
        stopReview();
        G.moves = G.backup.moves; G.review = G.backup.review; G.result = G.backup.result; G.backup = null;
        G.view = 0; b.remove();
        $('review-summary').classList.toggle('hidden', !G.review);
        if (G.review) renderSummary();
        renderAll(false);
      };
      $('move-feedback').before(b);
    } else if (!G.backup && b) b.remove();
  }

  function startLiveAnalysis() {
    if (reviewing) return;
    const host = analysisHost();
    host.cancel();
    if (!liveOn) { $('engine-lines').innerHTML = '<div class="hint">Engine pausiert.</div>'; const ra = reviewArrow(); board.setArrows(ra ? [ra] : []); return; }
    const k = G.view, gid = G.id;
    const pos = posAt(k);
    const st = pos.status();
    if (st === 'checkmate' || st === 'stalemate') {
      $('engine-lines').innerHTML = `<div class="eline"><span class="pv">${st === 'checkmate' ? 'Schachmatt' : 'Patt'}</span></div>`;
      if (st === 'checkmate') setEvalBar(pos.side === 0 ? -10000 : 10000, 0); else setEvalBar(0, null);
      board.setArrows([]); $('an-depth').textContent = '–';
      return;
    }
    $('engine-lines').innerHTML = '<div class="hint">Engine rechnet …</div>';
    const stm = pos.side;
    host.search(G.startFen, ucis(k), { timeMs: E.sf ? 15000 : 12000, multipv: 3, infinite: true, analysis: true }, (info) => {
      if (!G || G.id !== gid || G.view !== k || G.mode !== 'analysis') return;
      renderEngineLines(info, pos, stm);
    });
  }
  function renderEngineLines(info, pos, stm) {
    $('an-depth').textContent = 'Tiefe ' + info.depth + (E.sf ? ' · SF' : '');
    const box = $('engine-lines');
    box.innerHTML = '';
    info.lines.forEach((l, i) => {
      const cp = lineCp(l), wcp = stm === 0 ? cp : -cp;
      const mw = l.mate != null ? (stm === 0 ? l.mate : -l.mate) : null;
      const p = Core.Position.fromFen(pos.fen());
      const parts = [];
      let no = p.full, first = true;
      for (const u of l.pv.slice(0, 10)) {
        const m = p.moveFromUci(u); if (!m) break;
        const san = figSan(p.toSan(m));
        if (p.side === 0) parts.push(no + '. ' + san);
        else parts.push((first ? no + '… ' : '') + san);
        if (p.side === 1) no++;
        p.make(m); first = false;
      }
      const d = document.createElement('div');
      d.className = 'eline';
      d.innerHTML = `<span class="ev ${wcp >= 0 ? 'w' : 'b'}">${fmtEval(wcp, mw)}</span><span class="pv">${esc(parts.join(' '))}</span>`;
      d.title = 'Klicken: Zug ausführen';
      d.onclick = () => { if (l.pv[0]) analysisMove(l.pv[0]); };
      box.appendChild(d);
      if (i === 0) setEvalBar(wcp, mw);
    });
    const arrows = [];
    info.lines.slice(0, 2).forEach((l, i) => {
      if (!l.pv[0]) return;
      arrows.push({ from: Core.nameToSq(l.pv[0].slice(0, 2)), to: Core.nameToSq(l.pv[0].slice(2, 4)), color: i === 0 ? 'rgba(60,170,110,.85)' : 'rgba(60,170,110,.35)', width: i === 0 ? .17 : .12 });
    });
    const rev = reviewArrow();
    board.setArrows(rev ? arrows.concat([rev]) : arrows);
  }
  $('an-toggle').onclick = () => {
    liveOn = !liveOn;
    $('an-toggle').textContent = liveOn ? 'Engine aus' : 'Engine an';
    startLiveAnalysis();
  };

  // ----- Partie-Analyse (Review) -----
  let reviewing = false, reviewToken = 0;
  function stopReview() {
    if (!reviewing) return;
    reviewing = false; reviewToken++;
    analysisHost().cancel();
    $('review-progress').classList.add('hidden');
    $('an-review').disabled = false;
  }
  async function runReview() {
    if (!G.moves.length) { toast('Keine Züge zum Analysieren.'); return; }
    stopReview();
    reviewing = true;
    const token = ++reviewToken, gid = G.id;
    analysisHost().cancel();
    $('an-review').disabled = true;
    $('review-progress').classList.remove('hidden');
    $('review-summary').classList.add('hidden');
    const n = G.moves.length;
    const evals = [], mates = [], best = [], bestLine = [];
    const host = analysisHost();
    for (let k = 0; k <= n; k++) {
      if (token !== reviewToken || !G || G.id !== gid) return;
      $('review-bar').style.width = (k / n * 100) + '%';
      $('review-text').textContent = `Analysiere Zug ${k} / ${n} …`;
      const pos = posAt(k);
      const st = pos.status();
      if (st === 'checkmate') { evals[k] = pos.side === 0 ? -10000 : 10000; mates[k] = 0; continue; }
      if (st === 'stalemate' || st === 'insufficient') { evals[k] = 0; mates[k] = null; continue; }
      const res = await host.search(G.startFen, ucis(k), { timeMs: S.reviewTime, multipv: 1, analysis: true });
      if (token !== reviewToken) return;
      if (!res || !res.lines || !res.lines[0]) { evals[k] = evals[k - 1] || 0; continue; }
      const l = res.lines[0], stm = pos.side, cp = lineCp(l);
      evals[k] = stm === 0 ? cp : -cp;
      mates[k] = l.mate != null ? (stm === 0 ? l.mate : -l.mate) : null;
      best[k] = res.bestmove || l.pv[0];
      bestLine[k] = l;
    }
    const cls = [], drops = [];
    for (let k = 1; k <= n; k++) {
      const mv = G.moves[k - 1], sg = mv.color === 0 ? 1 : -1;
      const before = winPct(sg * evals[k - 1]), after = winPct(sg * evals[k]);
      const drop = Math.max(0, before - after);
      drops[k] = drop;
      const inBook = G.startFen === START && Book.isBook(ucis(k - 1), mv.uci);
      if (inBook && drop < 12) cls[k] = 'book';
      else if (mv.uci === best[k - 1]) cls[k] = 'best';
      else if (drop < 2) cls[k] = 'excellent';
      else if (drop < 5) cls[k] = 'good';
      else if (drop < 10) cls[k] = 'inaccuracy';
      else if (drop < 20) cls[k] = 'mistake';
      else cls[k] = 'blunder';
    }
    G.review = { evals, mates, best, bestLine, cls, drops };
    reviewing = false;
    $('review-progress').classList.add('hidden');
    $('an-review').disabled = false;
    renderSummary();
    $('review-summary').classList.remove('hidden');
    renderAll(false);
    const acc = accuracies();
    const hum = (G.setup && G.setup.mode !== '2p' && G.human && G.human[0] !== G.human[1]) ? (G.human[0] ? 0 : 1) : null;
    if (hum != null && S.comments) {
      const a = acc[hum];
      $('move-feedback').textContent = a >= 85 ? `Genauigkeit ${a.toFixed(0)} %. Benny ist beeindruckt. Wirklich.` : a >= 65 ? `Genauigkeit ${a.toFixed(0)} %. Solide! Benny hätte 2 % mehr gehabt.` : `Genauigkeit ${a.toFixed(0)} %. Benny sagt nichts. Benny zeigt nur auf die roten Züge.`;
    }
  }
  function accuracies() {
    const R = G.review, acc = [[], []];
    for (let k = 1; k < R.cls.length; k++) {
      const c = G.moves[k - 1].color;
      acc[c].push(Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * R.drops[k]) - 3.1669)));
    }
    return acc.map(a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 100);
  }
  function renderSummary() {
    const R = G.review; if (!R) return;
    const acc = accuracies();
    const cnt = [{}, {}];
    for (let k = 1; k < R.cls.length; k++) { const c = G.moves[k - 1].color; cnt[c][R.cls[k]] = (cnt[c][R.cls[k]] || 0) + 1; }
    const row = (c) => {
      const x = cnt[c];
      return `<div><b>${esc(nameOf(c))}</b><div class="h">${x.inaccuracy || 0} ?! · ${x.mistake || 0} ? · ${x.blunder || 0} ??</div></div><div class="acc">${acc[c].toFixed(1)}%</div><div class="h">Genauigkeit</div>`;
    };
    $('review-summary').innerHTML = row(0) + row(1);
  }
  function reviewArrow() {
    const R = G.review, k = G.view;
    if (!R || k < 1 || !R.cls[k] || !['inaccuracy', 'mistake', 'blunder'].includes(R.cls[k])) return null;
    const b = R.best[k - 1]; if (!b) return null;
    return { from: Core.nameToSq(b.slice(0, 2)), to: Core.nameToSq(b.slice(2, 4)), color: 'rgba(80,140,255,.75)', width: .14, dash: true };
  }
  function renderReviewMarks() {
    const R = G.review, k = G.view;
    const fb = $('move-feedback');
    if (!R || k < 1 || !R.cls[k]) { board.setBadge(-1); if (!reviewing) fb.textContent = ''; return; }
    const c = CLS[R.cls[k]];
    const mv = G.moves[k - 1];
    board.setBadge(Core.nameToSq(mv.uci.slice(2, 4)), c.t, c.c);
    let txt = `${figSan(mv.san)} – ${c.n}`;
    if (['inaccuracy', 'mistake', 'blunder'].includes(R.cls[k]) && R.best[k - 1]) {
      const p = posAt(k - 1); const m = p.moveFromUci(R.best[k - 1]);
      if (m) txt += `. Besser war ${figSan(p.toSan(m))} (${fmtEval(R.evals[k - 1], R.mates[k - 1])}) – blauer Pfeil.`;
    }
    fb.innerHTML = `<span style="color:${c.c};font-weight:700">${esc(txt)}</span>`;
  }
  function renderEvalGraph() {
    const el = $('evalgraph');
    const R = G.review;
    const n = G.moves.length;
    if (!R || !n) { el.innerHTML = '<svg viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="0" y1="20" x2="100" y2="20" stroke="#2a3554" stroke-width=".4"/></svg>'; return; }
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const v = R.mates[k] != null ? (R.evals[k] > 0 ? 100 : 0) : winPct(R.evals[k] || 0);
      pts.push([k / n * 100, 40 - v / 100 * 40]);
    }
    let area = `M0,40 ` + pts.map(p => `L${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ') + ' L100,40 Z';
    let dots = '';
    for (let k = 1; k <= n; k++) {
      const c = R.cls[k];
      if (c === 'blunder' || c === 'mistake') dots += `<circle cx="${pts[k][0]}" cy="${pts[k][1]}" r="1.1" fill="${CLS[c].c}"/>`;
    }
    const x = G.view / n * 100;
    el.innerHTML = `<svg viewBox="0 0 100 40" preserveAspectRatio="none"><rect width="100" height="40" fill="#1d2230"/><path d="${area}" fill="#e9e9e9"/><line x1="0" y1="20" x2="100" y2="20" stroke="#888" stroke-width=".2"/>${dots}<line x1="${x}" y1="0" x2="${x}" y2="40" stroke="#f5b942" stroke-width=".5"/></svg>`;
    el.onclick = (e) => { const r = el.getBoundingClientRect(); goTo(Math.round((e.clientX - r.left) / r.width * n)); };
  }
  $('an-review').onclick = () => runReview();

  // ----- Import / Export -----
  function toPgn() {
    const date = new Date();
    const d = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
    const res = G.result || '*';
    let h = `[Event "Benny vs. Maxi"]\n[Site "Zuhause"]\n[Date "${d}"]\n[White "${G.names.w}"]\n[Black "${G.names.b}"]\n[Result "${res}"]\n`;
    if (G.startFen !== START) h += `[SetUp "1"]\n[FEN "${G.startFen}"]\n`;
    let body = '';
    const startNo = Core.Position.fromFen(G.startFen).full;
    G.moves.forEach((m, i) => {
      const color = sideAt(i), no = startNo + Math.floor((i + G.startSide) / 2);
      if (color === 0) body += no + '. ';
      else if (i === 0) body += no + '... ';
      body += m.san + ' ';
    });
    return h + '\n' + body + res + '\n';
  }
  function parsePgn(text) {
    const headers = {};
    text.replace(/\[(\w+)\s+"([^"]*)"\]/g, (_, k, v) => { headers[k] = v; return ''; });
    let body = text.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
    let prev; do { prev = body; body = body.replace(/\([^()]*\)/g, ' '); } while (body !== prev);
    body = body.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ');
    const tm = /(1-0|0-1|1\/2-1\/2)\s*$/.exec(body.trim());
    if (tm && !headers.Result) headers.Result = tm[1];
    body = body.replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ');
    const tokens = body.split(/\s+/).filter(Boolean);
    const startFen = headers.FEN || START;
    const pos = Core.Position.fromFen(startFen);
    const moves = [];
    for (const t of tokens) {
      const m = pos.moveFromSan(t);
      if (!m) throw new Error('Unbekannter Zug: ' + t);
      const color = pos.side, san = pos.toSan(m), uci = Core.moveToUci(m);
      pos.make(m);
      moves.push({ uci, san, fen: pos.fen(), color });
    }
    return { headers, startFen, moves };
  }
  $('an-import').onclick = () => { $('import-text').value = ''; openDlg('dlg-import'); setTimeout(() => $('import-text').focus(), 50); };
  $('import-go').onclick = () => {
    const txt = $('import-text').value.trim();
    if (!txt) return;
    try {
      stopEverything();
      const isFen = /^[rnbqkpRNBQKP1-8]+(\/[rnbqkpRNBQKP1-8]+){7}\s+[wb]/.test(txt);
      if (isFen) {
        const p = Core.Position.fromFen(txt);
        validatePosition(p);
        G = newGameState({ mode: 'analysis', startFen: p.fen() });
        board.setFlipped(p.side === 1);
      } else {
        const r = parsePgn(txt);
        G = newGameState({ mode: 'analysis', startFen: r.startFen, names: { w: r.headers.White || 'Weiß', b: r.headers.Black || 'Schwarz' }, result: r.headers.Result && r.headers.Result !== '*' ? r.headers.Result : null });
        G.moves = r.moves; G.pos = posAt(G.moves.length);
        board.setFlipped(false);
      }
      closeDlg();
      enterAnalysis('keep');
      toast('Geladen.');
    } catch (e) { alert('Konnte nicht geladen werden: ' + e.message); }
  };
  $('an-export').onclick = () => {
    const pgn = toPgn();
    (navigator.clipboard ? navigator.clipboard.writeText(pgn) : Promise.reject()).then(() => toast('PGN in die Zwischenablage kopiert.'), () => { $('import-text').value = pgn; openDlg('dlg-import'); });
  };
  $('an-new').onclick = () => { stopEverything(); G = newGameState({ mode: 'analysis' }); board.setFlipped(false); enterAnalysis('keep'); };
  $('an-play').onclick = () => {
    const fen = fenAt(G.view);
    const p = Core.Position.fromFen(fen);
    if (p.status()) { toast('Die Partie ist in dieser Stellung schon vorbei.'); return; }
    const max = +$('elo').max, elo = S.botElo;
    startGame({ mode: 'bot', startFen: fen, tc: 0, humanColor: p.side, human: S.botName, bot: { elo: elo >= max ? 0 : elo, label: eloLevel(elo, max), name: botNameFor(elo, max), init: 'B' } });
  };

  // ----- Stellungs-Editor -----
  let edBoard = null, edPiece = 1;
  const PAL = [6, 5, 4, 3, 2, 1, 14, 13, 12, 11, 10, 9];
  function buildPalette() {
    const pal = $('palette'); pal.innerHTML = '';
    PAL.forEach(p => {
      const d = document.createElement('div');
      d.className = 'pp' + (p === edPiece ? ' on' : '');
      d.innerHTML = pieceSvg(p);
      d.onclick = () => { edPiece = p; buildPalette(); };
      pal.appendChild(d);
    });
    const del = document.createElement('div');
    del.className = 'pp' + (edPiece === 0 ? ' on' : ''); del.textContent = '✕'; del.title = 'Radierer';
    del.onclick = () => { edPiece = 0; buildPalette(); };
    pal.appendChild(del);
  }
  function enterEditor() {
    stopEverything();
    analysisHost().cancel();
    const p = posAt(G.view);
    edBoard = Int8Array.from(p.b);
    $('ed-side').value = p.side ? 'b' : 'w';
    ['K', 'Q', 'k', 'q'].forEach((c, i) => $('ed-' + c).checked = !!(p.castle & (1 << i)));
    $('editor-bar').classList.remove('hidden');
    document.documentElement.classList.add('editing');
    board.editor = true;
    board.setArrows([]); board.setBadge(-1); board.setLast(-1); board.setCheck(-1); board.select(-1);
    buildPalette();
    board.sync(edBoard, null, false);
    $('engine-lines').innerHTML = '<div class="hint">Editor aktiv – „Fertig“ startet die Analyse.</div>';
  }
  board.onEditorClick = (sq, right) => {
    if (right || edPiece === 0 || edBoard[sq] === edPiece) edBoard[sq] = 0;
    else {
      if ((edPiece & 7) === 6) for (let s = 0; s < 128; s++) if (edBoard[s] === edPiece) edBoard[s] = 0;
      edBoard[sq] = edPiece;
    }
    board.sync(edBoard, null, false);
  };
  function editorFen() {
    let s = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = edBoard[r * 16 + f];
        if (!p) { e++; continue; }
        if (e) { s += e; e = 0; }
        const ch = ' pnbrqk'[p & 7]; s += (p >> 3) ? ch : ch.toUpperCase();
      }
      if (e) s += e;
      if (r) s += '/';
    }
    const c = ['K', 'Q', 'k', 'q'].filter(x => $('ed-' + x).checked).join('') || '-';
    return `${s} ${$('ed-side').value} ${c} - 0 1`;
  }
  function validatePosition(p) {
    let wk = 0, bk = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const x = p.b[sq];
      if (x === 6) wk++; if (x === 14) bk++;
      if ((x & 7) === 1 && ((sq >> 4) === 0 || (sq >> 4) === 7)) throw new Error('Bauern dürfen nicht auf der 1. oder 8. Reihe stehen.');
    }
    if (wk !== 1 || bk !== 1) throw new Error('Jede Seite braucht genau einen König.');
    if (p.attacked(p.kings[1 - p.side], p.side)) throw new Error('Die Seite, die nicht am Zug ist, steht im Schach – so geht das nicht.');
  }
  $('an-editor').onclick = enterEditor;
  $('ed-start').onclick = () => { edBoard = Int8Array.from(Core.Position.fromFen(START).b); ['K', 'Q', 'k', 'q'].forEach(c => $('ed-' + c).checked = true); $('ed-side').value = 'w'; board.sync(edBoard, null, false); };
  $('ed-clear').onclick = () => { edBoard = new Int8Array(128); ['K', 'Q', 'k', 'q'].forEach(c => $('ed-' + c).checked = false); board.sync(edBoard, null, false); };
  $('ed-flip').onclick = () => { board.setFlipped(!board.flipped); board.sync(edBoard, null, false); };
  $('ed-done').onclick = () => {
    try {
      const p = Core.Position.fromFen(editorFen());
      validatePosition(p);
      G = newGameState({ mode: 'analysis', startFen: p.fen() });
      $('editor-bar').classList.add('hidden'); board.editor = false;
      document.documentElement.classList.remove('editing');
      enterAnalysis('keep');
    } catch (e) { alert(e.message); }
  };

  // ---------------- Partien speichern ----------------
  const GKEY = 'bvm_games_v1';
  const loadGames = () => JSON.parse(localStorage.getItem(GKEY) || '[]');
  function saveGame() {
    if (!G.moves.length) return;
    const list = loadGames();
    list.unshift({
      id: Date.now(), date: new Date().toISOString(), mode: G.mode, white: G.names.w, black: G.names.b,
      result: G.result, reason: G.reason, tc: G.mode === 'corr' ? 0 : G.tc, startFen: G.startFen, moves: G.moves.map(m => m.uci),
      opening: G.startFen === START ? Book.nameFor(ucis()) : null,
    });
    localStorage.setItem(GKEY, JSON.stringify(list.slice(0, 300)));
  }
  function loadIntoAnalysis(startFen, moveUcis, names, result) {
    stopEverything();
    G = newGameState({ mode: 'analysis', startFen, names, result });
    const p = Core.Position.fromFen(startFen);
    for (const u of moveUcis) { const m = p.moveFromUci(u); if (!m) break; const color = p.side; const san = p.toSan(m); p.make(m); G.moves.push({ uci: u, san, fen: p.fen(), color }); }
    G.pos = p;
    enterAnalysis('keep');
  }
  function renderGames() {
    const list = loadGames(), el = $('games-list');
    if (!list.length) { el.innerHTML = '<p class="sub">Noch keine Partien. Ab ans Brett!</p>'; return; }
    el.innerHTML = '';
    const modeName = { bot: 'Bot', legend: 'Legende', '2p': '2 Spieler', corr: 'Online' };
    list.forEach((g, i) => {
      const d = document.createElement('div');
      d.className = 'grow';
      const dt = new Date(g.date);
      d.innerHTML = `<div class="res">${(g.result || '*').replace('1/2-1/2', '½–½')}</div><div class="gm"><div class="gt">${esc(g.white)} – ${esc(g.black)}</div>
        <div class="gd">${dt.toLocaleDateString('de-DE')} ${dt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · ${modeName[g.mode] || g.mode} · ${g.tc ? g.tc / 60000 + ' min' : 'ohne Uhr'} · ${Math.ceil(g.moves.length / 2)} Züge · ${esc(g.reason || '')}${g.opening ? ' · ' + esc(g.opening) : ''}</div></div>`;
      const a = document.createElement('button'); a.textContent = 'Analysieren'; a.className = 'primary';
      a.onclick = () => loadIntoAnalysis(g.startFen, g.moves, { w: g.white, b: g.black }, g.result);
      const del = document.createElement('button'); del.textContent = '🗑'; del.title = 'Löschen';
      del.onclick = () => { if (!confirm('Partie löschen?')) return; const l = loadGames(); l.splice(i, 1); localStorage.setItem(GKEY, JSON.stringify(l)); renderGames(); };
      d.append(a, del);
      el.appendChild(d);
    });
  }

  // ---------------- Öffentliche Schnittstelle (für online.js / Tests) ----------------
  window.App = {
    Core, S, saveSettings, hooks, board, E,
    get G() { return G; }, set G(v) { G = v; },
    newGameState, posAt, ucis, sideAt, nameOf, renderAll, renderPlayers, renderClocks, setPanelMode,
    showScreen, openDlg, closeDlg, toast, showComment, sayEvent, Comm, esc, figSan,
    stopEverything, endGame, applyMove, undoMoves, goTo, moveInfo, playSound, evalPosition, reactToEval,
    updateEvalFromCache, makeSeg, bindColorSeg, pickColor, loadIntoAnalysis, SND,
  };
  window.__app = window.App;

  updateEnginePill();
  showScreen('menu');
})();
