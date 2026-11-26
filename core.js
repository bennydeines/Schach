/* ============================================================
   ChessCore – Regeln, Zuggenerator, FEN, SAN, Zobrist-Hashing
   Wird im Hauptfenster UND im Engine-Worker verwendet.
   Alles muss innerhalb dieser Funktion stehen (wird per toString()
   in den Worker kopiert).
   ============================================================ */
function ChessCore() {
  'use strict';
  const WHITE = 0, BLACK = 1;
  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  const F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8;
  const N_OFF = [-33, -31, -18, -14, 14, 18, 31, 33];
  const B_OFF = [-17, -15, 15, 17];
  const R_OFF = [-16, -1, 1, 16];
  const K_OFF = [-17, -16, -15, -1, 1, 15, 16, 17];
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const MAX_HIST = 4096;

  // ---------- Zobrist ----------
  let seed = 0x2F6B3A1D | 0;
  function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; }
  const ZP_LO = new Int32Array(16 * 128), ZP_HI = new Int32Array(16 * 128);
  for (let i = 0; i < 16 * 128; i++) { ZP_LO[i] = rnd(); ZP_HI[i] = rnd(); }
  const ZC_LO = new Int32Array(16), ZC_HI = new Int32Array(16);
  for (let i = 0; i < 16; i++) { ZC_LO[i] = rnd(); ZC_HI[i] = rnd(); }
  const ZE_LO = new Int32Array(8), ZE_HI = new Int32Array(8);
  for (let i = 0; i < 8; i++) { ZE_LO[i] = rnd(); ZE_HI[i] = rnd(); }
  const ZS_LO = rnd(), ZS_HI = rnd();

  const CASTLE_MASK = new Int32Array(128).fill(15);
  CASTLE_MASK[0] = 15 & ~2; CASTLE_MASK[7] = 15 & ~1; CASTLE_MASK[4] = 15 & ~3;
  CASTLE_MASK[112] = 15 & ~8; CASTLE_MASK[119] = 15 & ~4; CASTLE_MASK[116] = 15 & ~12;

  const sqName = (sq) => 'abcdefgh'[sq & 7] + ((sq >> 4) + 1);
  const nameToSq = (s) => (s.charCodeAt(1) - 49) * 16 + (s.charCodeAt(0) - 97);
  const mkMove = (from, to, promo, flags) => from | (to << 7) | (promo << 14) | (flags << 17);
  const mFrom = (m) => m & 127, mTo = (m) => (m >> 7) & 127, mPromo = (m) => (m >> 14) & 7, mFlags = (m) => m >> 17;
  const PIECE_CHARS = ' pnbrqk';

  class Position {
    constructor() {
      this.b = new Int8Array(128);
      this.side = WHITE; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
      this.kings = [4, 116];
      this.hlo = 0; this.hhi = 0;
      this.U = new Int32Array(MAX_HIST * 8);
      this.histLo = new Int32Array(MAX_HIST); this.histHi = new Int32Array(MAX_HIST);
      this.sp = 0;
    }
    static fromFen(fen) { const p = new Position(); p.setFen(fen || START_FEN); return p; }

    setFen(fen) {
      const parts = fen.trim().split(/\s+/);
      this.b.fill(0);
      let r = 7, f = 0;
      for (const ch of parts[0]) {
        if (ch === '/') { r--; f = 0; continue; }
        if (ch >= '1' && ch <= '8') { f += +ch; continue; }
        const lower = ch.toLowerCase();
        const t = PIECE_CHARS.indexOf(lower);
        if (t <= 0) throw new Error('Ungültige FEN');
        const color = ch === lower ? BLACK : WHITE;
        const sq = r * 16 + f;
        this.b[sq] = t | (color << 3);
        if (t === KING) this.kings[color] = sq;
        f++;
      }
      this.side = (parts[1] || 'w') === 'b' ? BLACK : WHITE;
      const c = parts[2] || '-';
      this.castle = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0);
      if (this.b[4] !== KING) this.castle &= ~3;
      if (this.b[7] !== ROOK) this.castle &= ~1;
      if (this.b[0] !== ROOK) this.castle &= ~2;
      if (this.b[116] !== (KING | 8)) this.castle &= ~12;
      if (this.b[119] !== (ROOK | 8)) this.castle &= ~4;
      if (this.b[112] !== (ROOK | 8)) this.castle &= ~8;
      this.ep = (parts[3] && parts[3] !== '-') ? nameToSq(parts[3]) : -1;
      this.half = parseInt(parts[4] || '0', 10) || 0;
      this.full = parseInt(parts[5] || '1', 10) || 1;
      this.sp = 0;
      this.computeHash();
    }

    computeHash() {
      let lo = 0, hi = 0;
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = this.b[sq];
        if (p) { lo ^= ZP_LO[p * 128 + sq]; hi ^= ZP_HI[p * 128 + sq]; }
      }
      lo ^= ZC_LO[this.castle]; hi ^= ZC_HI[this.castle];
      if (this.ep >= 0) { lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7]; }
      if (this.side) { lo ^= ZS_LO; hi ^= ZS_HI; }
      this.hlo = lo; this.hhi = hi;
    }

    fen() {
      let s = '';
      for (let r = 7; r >= 0; r--) {
        let empty = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.b[r * 16 + f];
          if (!p) { empty++; continue; }
          if (empty) { s += empty; empty = 0; }
          const ch = PIECE_CHARS[p & 7];
          s += (p >> 3) ? ch : ch.toUpperCase();
        }
        if (empty) s += empty;
        if (r) s += '/';
      }
      let c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
      return s + ' ' + (this.side ? 'b' : 'w') + ' ' + (c || '-') + ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
    }

    clone() { return Position.fromFen(this.fen()); }

    attacked(sq, by) {
      const b = this.b;
      let s;
      if (by === WHITE) {
        s = sq - 15; if (!(s & 0x88) && b[s] === PAWN) return true;
        s = sq - 17; if (!(s & 0x88) && b[s] === PAWN) return true;
      } else {
        s = sq + 15; if (!(s & 0x88) && b[s] === (PAWN | 8)) return true;
        s = sq + 17; if (!(s & 0x88) && b[s] === (PAWN | 8)) return true;
      }
      const bb = by << 3;
      const kn = KNIGHT | bb, kg = KING | bb, bi = BISHOP | bb, ro = ROOK | bb, qu = QUEEN | bb;
      for (let i = 0; i < 8; i++) { s = sq + N_OFF[i]; if (!(s & 0x88) && b[s] === kn) return true; }
      for (let i = 0; i < 8; i++) { s = sq + K_OFF[i]; if (!(s & 0x88) && b[s] === kg) return true; }
      for (let i = 0; i < 4; i++) {
        const d = B_OFF[i]; s = sq + d;
        while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === bi || p === qu) return true; break; } s += d; }
      }
      for (let i = 0; i < 4; i++) {
        const d = R_OFF[i]; s = sq + d;
        while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === ro || p === qu) return true; break; } s += d; }
      }
      return false;
    }

    inCheck() { return this.attacked(this.kings[this.side], this.side ^ 1); }

    gen(out, n, capsOnly) {
      const b = this.b, us = this.side, them = us ^ 1;
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = b[sq];
        if (!p || (p >> 3) !== us) continue;
        const t = p & 7;
        if (t === PAWN) {
          const dir = us === WHITE ? 16 : -16;
          const r = sq >> 4;
          const promoRank = us === WHITE ? 6 : 1;
          const startRank = us === WHITE ? 1 : 6;
          const to = sq + dir;
          if (!(to & 0x88) && b[to] === 0) {
            if (r === promoRank) {
              out[n++] = mkMove(sq, to, QUEEN, 0);
              if (!capsOnly) { out[n++] = mkMove(sq, to, KNIGHT, 0); out[n++] = mkMove(sq, to, ROOK, 0); out[n++] = mkMove(sq, to, BISHOP, 0); }
            } else if (!capsOnly) {
              out[n++] = mkMove(sq, to, 0, 0);
              if (r === startRank && b[to + dir] === 0) out[n++] = mkMove(sq, to + dir, 0, F_DOUBLE);
            }
          }
          for (let k = -1; k <= 1; k += 2) {
            const c = sq + dir + k;
            if (c & 0x88) continue;
            const q = b[c];
            if (q && (q >> 3) === them) {
              if (r === promoRank) {
                out[n++] = mkMove(sq, c, QUEEN, F_CAP); out[n++] = mkMove(sq, c, KNIGHT, F_CAP);
                out[n++] = mkMove(sq, c, ROOK, F_CAP); out[n++] = mkMove(sq, c, BISHOP, F_CAP);
              } else out[n++] = mkMove(sq, c, 0, F_CAP);
            } else if (c === this.ep && q === 0) {
              out[n++] = mkMove(sq, c, 0, F_CAP | F_EP);
            }
          }
        } else if (t === KNIGHT || t === KING) {
          const offs = t === KNIGHT ? N_OFF : K_OFF;
          for (let i = 0; i < 8; i++) {
            const to = sq + offs[i];
            if (to & 0x88) continue;
            const q = b[to];
            if (!q) { if (!capsOnly) out[n++] = mkMove(sq, to, 0, 0); }
            else if ((q >> 3) === them) out[n++] = mkMove(sq, to, 0, F_CAP);
          }
          if (t === KING && !capsOnly) {
            if (us === WHITE && sq === 4) {
              if ((this.castle & 1) && !b[5] && !b[6] && b[7] === ROOK && !this.attacked(4, them) && !this.attacked(5, them)) out[n++] = mkMove(4, 6, 0, F_CASTLE);
              if ((this.castle & 2) && !b[3] && !b[2] && !b[1] && b[0] === ROOK && !this.attacked(4, them) && !this.attacked(3, them)) out[n++] = mkMove(4, 2, 0, F_CASTLE);
            } else if (us === BLACK && sq === 116) {
              if ((this.castle & 4) && !b[117] && !b[118] && b[119] === (ROOK | 8) && !this.attacked(116, them) && !this.attacked(117, them)) out[n++] = mkMove(116, 118, 0, F_CASTLE);
              if ((this.castle & 8) && !b[115] && !b[114] && !b[113] && b[112] === (ROOK | 8) && !this.attacked(116, them) && !this.attacked(115, them)) out[n++] = mkMove(116, 114, 0, F_CASTLE);
            }
          }
        } else {
          const offs = t === BISHOP ? B_OFF : t === ROOK ? R_OFF : K_OFF;
          for (let i = 0; i < offs.length; i++) {
            const d = offs[i];
            let to = sq + d;
            while (!(to & 0x88)) {
              const q = b[to];
              if (!q) { if (!capsOnly) out[n++] = mkMove(sq, to, 0, 0); }
              else { if ((q >> 3) === them) out[n++] = mkMove(sq, to, 0, F_CAP); break; }
              to += d;
            }
          }
        }
      }
      return n;
    }

    make(m) {
      const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flags = m >> 17;
      const b = this.b, us = this.side, them = us ^ 1;
      const p = b[from];
      let cap = b[to];
      const u = this.sp * 8, U = this.U;
      U[u] = m; U[u + 2] = this.castle; U[u + 3] = this.ep; U[u + 4] = this.half; U[u + 5] = this.hlo; U[u + 6] = this.hhi; U[u + 7] = this.full;
      this.histLo[this.sp] = this.hlo; this.histHi[this.sp] = this.hhi;
      this.sp++;
      let lo = this.hlo, hi = this.hhi;
      if (this.ep >= 0) { lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7]; }
      lo ^= ZC_LO[this.castle]; hi ^= ZC_HI[this.castle];
      lo ^= ZP_LO[p * 128 + from]; hi ^= ZP_HI[p * 128 + from];
      if (flags & F_EP) {
        const cs = to + (us === WHITE ? -16 : 16);
        cap = b[cs]; b[cs] = 0;
        lo ^= ZP_LO[cap * 128 + cs]; hi ^= ZP_HI[cap * 128 + cs];
      } else if (cap) {
        lo ^= ZP_LO[cap * 128 + to]; hi ^= ZP_HI[cap * 128 + to];
      }
      U[u + 1] = cap;
      b[from] = 0;
      const np = promo ? (promo | (us << 3)) : p;
      b[to] = np;
      lo ^= ZP_LO[np * 128 + to]; hi ^= ZP_HI[np * 128 + to];
      if ((p & 7) === KING) {
        this.kings[us] = to;
        if (flags & F_CASTLE) {
          let rf, rt;
          if (to > from) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
          const rk = b[rf]; b[rf] = 0; b[rt] = rk;
          lo ^= ZP_LO[rk * 128 + rf] ^ ZP_LO[rk * 128 + rt]; hi ^= ZP_HI[rk * 128 + rf] ^ ZP_HI[rk * 128 + rt];
        }
      }
      this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
      lo ^= ZC_LO[this.castle]; hi ^= ZC_HI[this.castle];
      this.ep = -1;
      if (flags & F_DOUBLE) { this.ep = (from + to) >> 1; lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7]; }
      this.half = ((p & 7) === PAWN || cap) ? 0 : this.half + 1;
      if (us === BLACK) this.full++;
      this.side = them; lo ^= ZS_LO; hi ^= ZS_HI;
      this.hlo = lo; this.hhi = hi;
      if (this.attacked(this.kings[us], them)) { this.unmake(); return false; }
      return true;
    }

    unmake() {
      this.sp--;
      const u = this.sp * 8, U = this.U;
      const m = U[u], cap = U[u + 1];
      const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flags = m >> 17;
      this.side ^= 1;
      const us = this.side, b = this.b;
      let p = b[to];
      if (promo) p = PAWN | (us << 3);
      b[from] = p;
      if (flags & F_EP) { b[to] = 0; b[to + (us === WHITE ? -16 : 16)] = cap; }
      else b[to] = cap;
      if ((p & 7) === KING) {
        this.kings[us] = from;
        if (flags & F_CASTLE) {
          let rf, rt;
          if (to > from) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
          b[rf] = b[rt]; b[rt] = 0;
        }
      }
      this.castle = U[u + 2]; this.ep = U[u + 3]; this.half = U[u + 4]; this.hlo = U[u + 5]; this.hhi = U[u + 6]; this.full = U[u + 7];
    }

    makeNull() {
      const u = this.sp * 8, U = this.U;
      U[u] = 0; U[u + 1] = 0; U[u + 2] = this.castle; U[u + 3] = this.ep; U[u + 4] = this.half; U[u + 5] = this.hlo; U[u + 6] = this.hhi; U[u + 7] = this.full;
      this.histLo[this.sp] = this.hlo; this.histHi[this.sp] = this.hhi;
      this.sp++;
      if (this.ep >= 0) { this.hlo ^= ZE_LO[this.ep & 7]; this.hhi ^= ZE_HI[this.ep & 7]; this.ep = -1; }
      this.side ^= 1; this.hlo ^= ZS_LO; this.hhi ^= ZS_HI; this.half++;
    }
    unmakeNull() {
      this.sp--;
      const u = this.sp * 8, U = this.U;
      this.side ^= 1;
      this.castle = U[u + 2]; this.ep = U[u + 3]; this.half = U[u + 4]; this.hlo = U[u + 5]; this.hhi = U[u + 6]; this.full = U[u + 7];
    }

    isRepetition() {
      const stop = Math.max(0, this.sp - this.half);
      for (let i = this.sp - 2; i >= stop; i -= 2) {
        if (this.histLo[i] === this.hlo && this.histHi[i] === this.hhi) return true;
      }
      return false;
    }
    repetitionCount() {
      let c = 1;
      const stop = Math.max(0, this.sp - this.half);
      for (let i = this.sp - 2; i >= stop; i -= 2) if (this.histLo[i] === this.hlo && this.histHi[i] === this.hhi) c++;
      return c;
    }

    insufficient() {
      let minorsW = 0, minorsB = 0, bishopsColor = [];
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = this.b[sq]; if (!p) continue;
        const t = p & 7;
        if (t === PAWN || t === ROOK || t === QUEEN) return false;
        if (t === KNIGHT || t === BISHOP) {
          if (p >> 3) minorsB++; else minorsW++;
          if (t === BISHOP) bishopsColor.push(((sq >> 4) + (sq & 7)) & 1);
        }
      }
      if (minorsW + minorsB <= 1) return true;
      if (minorsW === 1 && minorsB === 1 && bishopsColor.length === 2 && bishopsColor[0] === bishopsColor[1]) return true;
      return false;
    }

    legalMoves() {
      const buf = new Int32Array(256);
      const n = this.gen(buf, 0, false);
      const res = [];
      for (let i = 0; i < n; i++) { if (this.make(buf[i])) { this.unmake(); res.push(buf[i]); } }
      return res;
    }

    hasNonPawn(color) {
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = this.b[sq];
        if (p && (p >> 3) === color) { const t = p & 7; if (t !== PAWN && t !== KING) return true; }
      }
      return false;
    }

    moveFromUci(u) {
      const ms = this.legalMoves();
      for (const m of ms) if (moveToUci(m) === u) return m;
      if (u.length === 4) for (const m of ms) if (moveToUci(m) === u + 'q') return m;
      return 0;
    }
    makeUci(u) { const m = this.moveFromUci(u); if (!m) return false; return this.make(m); }

    toSan(m) {
      const from = mFrom(m), to = mTo(m), promo = mPromo(m), flags = mFlags(m);
      const p = this.b[from], t = p & 7;
      let s;
      if (flags & F_CASTLE) s = to > from ? 'O-O' : 'O-O-O';
      else {
        s = '';
        if (t !== PAWN) {
          s = ' PNBRQK'[t];
          const others = this.legalMoves().filter(o => o !== m && mTo(o) === to && this.b[mFrom(o)] === p);
          if (others.length) {
            const sameFile = others.some(o => (mFrom(o) & 7) === (from & 7));
            const sameRank = others.some(o => (mFrom(o) >> 4) === (from >> 4));
            if (!sameFile) s += 'abcdefgh'[from & 7];
            else if (!sameRank) s += ((from >> 4) + 1);
            else s += sqName(from);
          }
        } else if (flags & F_CAP) s = 'abcdefgh'[from & 7];
        if (flags & F_CAP) s += 'x';
        s += sqName(to);
        if (promo) s += '=' + ' PNBRQK'[promo];
      }
      if (this.make(m)) {
        if (this.inCheck()) s += this.legalMoves().length === 0 ? '#' : '+';
        this.unmake();
      }
      return s;
    }

    moveFromSan(san) {
      const clean = san.replace(/[+#!?]/g, '').replace(/0/g, 'O').replace(/^([NBRQK])x?/, '$1').trim();
      const ms = this.legalMoves();
      for (const m of ms) {
        const s = this.toSan(m).replace(/[+#]/g, '');
        if (s === clean || s.replace('x', '') === clean.replace('x', '')) return m;
      }
      for (const m of ms) {
        const s = this.toSan(m).replace(/[+#=]/g, '');
        if (s === clean.replace('=', '')) return m;
      }
      return 0;
    }

    status() {
      const moves = this.legalMoves();
      if (moves.length === 0) return this.inCheck() ? 'checkmate' : 'stalemate';
      if (this.insufficient()) return 'insufficient';
      if (this.half >= 100) return 'fifty';
      if (this.repetitionCount() >= 3) return 'threefold';
      return null;
    }

    pieceAt(sq) { return this.b[sq]; }
  }

  function moveToUci(m) {
    const promo = mPromo(m);
    return sqName(mFrom(m)) + sqName(mTo(m)) + (promo ? ' pnbrqk'[promo] : '');
  }

  function perft(pos, depth) {
    if (depth === 0) return 1;
    const buf = new Int32Array(256);
    const n = pos.gen(buf, 0, false);
    let c = 0;
    for (let i = 0; i < n; i++) { if (pos.make(buf[i])) { c += perft(pos, depth - 1); pos.unmake(); } }
    return c;
  }

  return {
    WHITE, BLACK, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, F_CAP, F_EP, F_CASTLE, F_DOUBLE,
    N_OFF, B_OFF, R_OFF, K_OFF, START_FEN,
    Position, moveToUci, sqName, nameToSq, mkMove, mFrom, mTo, mPromo, mFlags, perft
  };
}
