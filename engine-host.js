/* ============================================================
   Engine-Host: startet Engines im Hintergrund (Web Worker)
   - BennyHost: eigene Engine (immer verfügbar, auch offline/Doppelklick)
   - StockfishHost: optional, wenn engine/stockfish_embedded.js befüllt ist
   ============================================================ */

function makeBennyWorker() {
  const src = ChessCore.toString() + '\n' + BennyEngine.toString() + '\n(' + bennyWorkerMain.toString() + ')();';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  return new Worker(url);
}

class BennyHost {
  constructor() {
    this.name = 'Benny-Engine';
    this.kind = 'benny';
    this.seq = 0;
    this.cur = null;
    this.inline = false;
    this._spawn();
  }
  _spawn() {
    this.ready = false;
    try {
      this.w = makeBennyWorker();
      this.w.onmessage = (e) => this._onMsg(e.data);
      this.w.onerror = (e) => { console.warn('Worker-Fehler, nutze Hauptthread', e); this._goInline(); };
      clearTimeout(this._readyTimer);
      this._readyTimer = setTimeout(() => { if (!this.ready) this._goInline(); }, 4000);
    } catch (err) {
      console.warn('Kein Web Worker möglich, nutze Hauptthread', err);
      this._goInline();
    }
  }
  _goInline() {
    if (this.inline) return;
    this.inline = true;
    try { this.w && this.w.terminate(); } catch (e) { }
    this.w = null;
    this.core = ChessCore();
    this.eng = BennyEngine(this.core);
    this.ready = true;
    if (this.cur && this.cur.pendingMsg) { const c = this.cur; this.cur = null; this.search(c.fen, c.moves, c.opts, c.onInfo).then(c.resolve); }
  }
  _onMsg(d) {
    if (d.type === 'ready') {
      this.ready = true; clearTimeout(this._readyTimer);
      if (this.cur && this.cur.pendingMsg) { this.w.postMessage(this.cur.pendingMsg); this.cur.pendingMsg = null; }
      return;
    }
    if (!this.cur || d.id !== this.cur.id) return;
    if (d.type === 'info') { this.cur.onInfo && this.cur.onInfo(d); return; }
    const c = this.cur; this.cur = null;
    if (d.type === 'done') c.resolve(d);
    else { console.error(d.message); c.resolve(null); }
  }
  search(fen, moves, opts, onInfo) {
    this.cancel();
    return new Promise((resolve) => {
      const id = ++this.seq;
      const msg = { cmd: 'search', id, fen, moves: moves || [], opts: opts || {} };
      this.cur = { id, resolve, onInfo, fen, moves, opts };
      if (this.inline) {
        setTimeout(() => {
          if (!this.cur || this.cur.id !== id) return;
          const pos = this.core.Position.fromFen(fen);
          for (const u of moves || []) pos.makeUci(u);
          const o = Object.assign({}, opts, { timeMs: Math.min(opts.timeMs || 1000, 1500), onInfo: (i) => onInfo && onInfo(i) });
          const res = this.eng.think(pos, o);
          if (this.cur && this.cur.id === id) { this.cur = null; resolve(res); }
        }, 30);
      } else if (!this.ready) {
        this.cur.pendingMsg = msg;
      } else {
        this.w.postMessage(msg);
      }
    });
  }
  cancel() {
    if (!this.cur) return;
    const c = this.cur; this.cur = null;
    c.resolve(null);
    if (!this.inline && this.w) {
      this.w.terminate();
      this._spawn();
    }
  }
  get busy() { return !!this.cur; }
}

class StockfishHost {
  constructor(worker, label) {
    this.w = worker;
    this.name = label || 'Stockfish';
    this.kind = 'stockfish';
    this.cur = null;
    this.pending = null;
    this.stopping = false;
    this.w.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data : (e.data && e.data.data) || '';
      line.split('\n').forEach(l => l && this._line(l.trim()));
    };
  }
  static create(timeoutMs) {
    return new Promise((resolve) => {
      let worker = null, label = 'Stockfish';
      try {
        if (window.STOCKFISH_EMBED && window.STOCKFISH_EMBED.js) {
          const emb = window.STOCKFISH_EMBED;
          label = emb.label || 'Stockfish';
          const prelude = `(function(){
            var b64 = ${JSON.stringify(emb.wasm || '')};
            if (b64) {
              var bin = Uint8Array.from(atob(b64), function(c){ return c.charCodeAt(0); });
              var origFetch = self.fetch ? self.fetch.bind(self) : null;
              self.fetch = function(url, o){
                var u = String(url && url.url || url);
                if (u.indexOf('.wasm') >= 0 || u.indexOf('blob:') === 0 || !origFetch) {
                  return Promise.resolve(new Response(bin, { headers: { 'Content-Type': 'application/wasm' } }));
                }
                return origFetch(url, o);
              };
              self.Module = self.Module || {}; self.Module.wasmBinary = bin;
            }
          })();\n`;
          const url = URL.createObjectURL(new Blob([prelude + emb.js], { type: 'text/javascript' }));
          worker = new Worker(url + '#stockfish.wasm');
        } else { resolve(null); return; }
      } catch (err) { console.warn('Stockfish nicht startbar', err); resolve(null); return; }

      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; try { worker.terminate(); } catch (e) { } resolve(null); } }, timeoutMs || 15000);
      worker.onerror = (e) => { if (!done) { done = true; clearTimeout(timer); console.warn('Stockfish-Fehler', e.message || e); resolve(null); } };
      worker.onmessage = (e) => {
        const line = typeof e.data === 'string' ? e.data : '';
        const m = /^id name (.+)$/m.exec(line);
        if (m) label = m[1].trim();
        if (line.indexOf('uciok') >= 0 && !done) {
          done = true; clearTimeout(timer);
          const host = new StockfishHost(worker, label);
          host._send('setoption name Hash value 64');
          host._send('isready');
          resolve(host);
        }
      };
      worker.postMessage('uci');
    });
  }
  _send(cmd) { this.w.postMessage(cmd); }
  _line(l) {
    if (!this.cur) {
      if (l.startsWith('bestmove') && this.stopping) { this.stopping = false; this._startPending(); }
      return;
    }
    if (l.startsWith('info') && l.indexOf(' pv ') > 0 && l.indexOf(' score ') > 0) {
      const depth = +(/ depth (\d+)/.exec(l) || [0, 0])[1];
      const mpv = +(/ multipv (\d+)/.exec(l) || [0, 1])[1];
      const sc = / score (cp|mate) (-?\d+)/.exec(l);
      const pv = l.split(' pv ')[1].trim().split(/\s+/);
      const nodes = +(/ nodes (\d+)/.exec(l) || [0, 0])[1];
      const nps = +(/ nps (\d+)/.exec(l) || [0, 0])[1];
      if (/ (upperbound|lowerbound)/.test(l)) return;
      const line = { score: sc[1] === 'cp' ? +sc[2] : (+sc[2] > 0 ? 30000 - 2 * +sc[2] : -30000 - 2 * +sc[2]), mate: sc[1] === 'mate' ? +sc[2] : null, pv };
      const c = this.cur;
      if (depth !== c.depth) { c.depth = depth; c.tmp = []; }
      c.tmp[mpv - 1] = line;
      if (mpv === c.multipv || c.tmp.filter(Boolean).length === c.multipv) {
        c.lines = c.tmp.filter(Boolean).slice();
        c.onInfo && c.onInfo({ depth, lines: c.lines, nodes, nps });
      }
    } else if (l.startsWith('bestmove')) {
      const c = this.cur; this.cur = null;
      const bm = l.split(/\s+/)[1];
      c.resolve({ bestmove: bm && bm !== '(none)' ? bm : null, lines: c.lines || [], depth: c.depth || 0 });
      this._startPending();
    }
  }
  _startPending() {
    if (!this.pending) return;
    const p = this.pending; this.pending = null;
    this._start(p);
  }
  _start(p) {
    const { fen, moves, opts, onInfo, resolve } = p;
    const multipv = opts.multipv || 1;
    this.cur = { resolve, onInfo, multipv, depth: 0, tmp: [], lines: [] };
    this._send('setoption name MultiPV value ' + multipv);
    if (opts.sfElo) {
      this._send('setoption name UCI_LimitStrength value true');
      this._send('setoption name UCI_Elo value ' + Math.max(1320, Math.min(3190, opts.sfElo)));
    } else this._send('setoption name UCI_LimitStrength value false');
    this._send('position fen ' + fen + (moves && moves.length ? ' moves ' + moves.join(' ') : ''));
    this._send('go movetime ' + Math.max(50, Math.round(opts.timeMs || 1000)));
  }
  search(fen, moves, opts, onInfo) {
    return new Promise((resolve) => {
      const p = { fen, moves, opts: opts || {}, onInfo, resolve };
      if (this.cur) {
        const c = this.cur; this.cur = null; c.resolve(null);
        this.pending = p; this.stopping = true; this._send('stop');
      } else if (this.stopping) {
        if (this.pending) this.pending.resolve(null);
        this.pending = p;
      } else this._start(p);
    });
  }
  cancel() {
    if (this.pending) { this.pending.resolve(null); this.pending = null; }
    if (this.cur) { const c = this.cur; this.cur = null; c.resolve(null); this.stopping = true; this._send('stop'); }
  }
  get busy() { return !!this.cur; }
}
