/* ============================================================
   BennyEngine – eigene Schach-Engine (Alpha-Beta / PVS)
   Features: Iterative Deepening, Transpositionstabelle, Nullzug,
   LMR, Killer/History, Quiescence, MultiPV, Elo-Abschwächung,
   Stil-Parameter für Legenden-Bots.
   ============================================================ */
function BennyEngine(Core) {
  'use strict';
  const { PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, F_CAP, N_OFF, B_OFF, R_OFF, K_OFF } = Core;
  const MATE = 30000, INF = 32000, MAXPLY = 100;

  const MAT_MG = [0, 82, 337, 365, 477, 1025, 0];
  const MAT_EG = [0, 94, 281, 297, 512, 936, 0];
  const PHASE_W = [0, 0, 1, 1, 2, 4, 0];
  const PST = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]
  };
  const KING_EG = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  const PASS_MG = [0, 5, 10, 15, 25, 40, 60, 0];
  const PASS_EG = [0, 10, 20, 35, 60, 100, 150, 0];

  const T_MG = new Int16Array(16 * 128), T_EG = new Int16Array(16 * 128);
  for (let t = 1; t <= 6; t++) {
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const r = sq >> 4, f = sq & 7;
      const wIdx = (7 - r) * 8 + f, bIdx = r * 8 + f;
      for (let c = 0; c < 2; c++) {
        const idx = c === 0 ? wIdx : bIdx;
        const p = t | (c << 3);
        let mg = MAT_MG[t] + PST[t][idx];
        let eg = MAT_EG[t] + (t === KING ? KING_EG[idx] : t === PAWN ? (PST[t][idx] >> 1) : PST[t][idx]);
        T_MG[p * 128 + sq] = mg; T_EG[p * 128 + sq] = eg;
      }
    }
  }

  let style = { aggr: 1.0, mobility: 1.0, contempt: 0, endgame: 1.0 };
  let engineColor = 0;

  const wMin = new Int8Array(10), wMax = new Int8Array(10), bMin = new Int8Array(10), bMax = new Int8Array(10);
  const wCnt = new Int8Array(10), bCnt = new Int8Array(10);
  const pawnsW = new Int16Array(16), pawnsB = new Int16Array(16);
  const rooks = new Int16Array(16);

  function evaluate(pos) {
    const b = pos.b;
    let mg = 0, eg = 0, phase = 0;
    let npW = 0, npB = 0, bishW = 0, bishB = 0, nPW = 0, nPB = 0, nR = 0;
    wCnt.fill(0); bCnt.fill(0); wMin.fill(8); bMin.fill(8); wMax.fill(-1); bMax.fill(-1);
    const wk = pos.kings[0], bk = pos.kings[1];
    const wkr = wk >> 4, wkf = wk & 7, bkr = bk >> 4, bkf = bk & 7;
    let attW = 0, attB = 0, attCntW = 0, attCntB = 0, hasQW = false, hasQB = false;
    let mobMg = 0, mobEg = 0;

    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p) continue;
      const t = p & 7, c = p >> 3;
      const sgn = c ? -1 : 1;
      mg += sgn * T_MG[p * 128 + sq];
      eg += sgn * T_EG[p * 128 + sq];
      phase += PHASE_W[t];
      const r = sq >> 4, f = sq & 7;
      if (t === PAWN) {
        if (c === 0) { pawnsW[nPW++] = sq; wCnt[f + 1]++; if (r < wMin[f + 1]) wMin[f + 1] = r; if (r > wMax[f + 1]) wMax[f + 1] = r; }
        else { pawnsB[nPB++] = sq; bCnt[f + 1]++; if (r < bMin[f + 1]) bMin[f + 1] = r; if (r > bMax[f + 1]) bMax[f + 1] = r; }
        continue;
      }
      if (t === KING) continue;
      if (c === 0) npW += MAT_MG[t]; else npB += MAT_MG[t];
      if (t === BISHOP) { if (c === 0) bishW++; else bishB++; }
      if (t === QUEEN) { if (c === 0) hasQW = true; else hasQB = true; }
      if (t === ROOK) rooks[nR++] = sq;
      const ekr = c ? wkr : bkr, ekf = c ? wkf : bkf;
      let mob = 0, att = 0;
      if (t === KNIGHT) {
        for (let i = 0; i < 8; i++) {
          const to = sq + N_OFF[i]; if (to & 0x88) continue;
          const q = b[to];
          if (!q || (q >> 3) !== c) mob++;
          const dr = (to >> 4) - ekr, df = (to & 7) - ekf;
          if (dr <= 1 && dr >= -1 && df <= 1 && df >= -1) att++;
        }
        mobMg += sgn * (mob - 4) * 4; mobEg += sgn * (mob - 4) * 4;
      } else {
        const offs = t === BISHOP ? B_OFF : t === ROOK ? R_OFF : K_OFF;
        for (let i = 0; i < offs.length; i++) {
          const d = offs[i]; let to = sq + d;
          while (!(to & 0x88)) {
            const q = b[to];
            const dr = (to >> 4) - ekr, df = (to & 7) - ekf;
            if (dr <= 1 && dr >= -1 && df <= 1 && df >= -1) att++;
            if (!q) { mob++; } else { if ((q >> 3) !== c) mob++; break; }
            to += d;
          }
        }
        if (t === BISHOP) { mobMg += sgn * (mob - 6) * 5; mobEg += sgn * (mob - 6) * 5; }
        else if (t === ROOK) { mobMg += sgn * (mob - 7) * 2; mobEg += sgn * (mob - 7) * 4; }
        else { mobMg += sgn * (mob - 13) * 1; mobEg += sgn * (mob - 13) * 2; }
      }
      if (att) {
        const w = t === KNIGHT ? 2 : t === BISHOP ? 2 : t === ROOK ? 3 : 5;
        if (c === 0) { attW += att * w; attCntW++; } else { attB += att * w; attCntB++; }
      }
    }

    if (nPW === 0 && nPB === 0 && npW <= 365 && npB <= 365) return 0;

    mg += mobMg * style.mobility; eg += mobEg * style.mobility;

    if (bishW >= 2) { mg += 30; eg += 45; }
    if (bishB >= 2) { mg -= 30; eg -= 45; }

    for (let i = 0; i < nPW; i++) {
      const sq = pawnsW[i], r = sq >> 4, f = (sq & 7) + 1;
      if (wCnt[f] > 1) { mg -= 6; eg -= 12; }
      if (!wCnt[f - 1] && !wCnt[f + 1]) { mg -= 10; eg -= 14; }
      if (bMax[f - 1] <= r && bMax[f] <= r && bMax[f + 1] <= r) {
        let ok = true;
        for (let ff = f - 1; ff <= f + 1; ff++) if (bCnt[ff] && bMax[ff] > r) ok = false;
        if (ok) { mg += PASS_MG[r]; eg += PASS_EG[r] * style.endgame; }
      }
    }
    for (let i = 0; i < nPB; i++) {
      const sq = pawnsB[i], r = sq >> 4, f = (sq & 7) + 1;
      if (bCnt[f] > 1) { mg += 6; eg += 12; }
      if (!bCnt[f - 1] && !bCnt[f + 1]) { mg += 10; eg += 14; }
      let ok = true;
      for (let ff = f - 1; ff <= f + 1; ff++) if (wCnt[ff] && wMin[ff] < r) ok = false;
      if (ok) { mg -= PASS_MG[7 - r]; eg -= PASS_EG[7 - r] * style.endgame; }
    }
    for (let i = 0; i < nR; i++) {
      const sq = rooks[i], f = (sq & 7) + 1, c = b[sq] >> 3;
      const own = c ? bCnt[f] : wCnt[f], opp = c ? wCnt[f] : bCnt[f];
      const bonus = !own ? (!opp ? 25 : 12) : 0;
      if (c) { mg -= bonus; eg -= bonus >> 1; } else { mg += bonus; eg += bonus >> 1; }
    }
    if (phase > 8) {
      if (wkr <= 1) {
        let sh = 0;
        for (let ff = Math.max(0, wkf - 1); ff <= Math.min(7, wkf + 1); ff++) {
          const p1 = b[(wkr + 1) * 16 + ff], p2 = wkr + 2 <= 7 ? b[(wkr + 2) * 16 + ff] : 0;
          if (p1 === PAWN) sh += 12; else if (p2 === PAWN) sh += 6; else sh -= 12;
        }
        mg += sh;
      }
      if (bkr >= 6) {
        let sh = 0;
        for (let ff = Math.max(0, bkf - 1); ff <= Math.min(7, bkf + 1); ff++) {
          const p1 = b[(bkr - 1) * 16 + ff], p2 = bkr - 2 >= 0 ? b[(bkr - 2) * 16 + ff] : 0;
          if (p1 === (PAWN | 8)) sh += 12; else if (p2 === (PAWN | 8)) sh += 6; else sh -= 12;
        }
        mg -= sh;
      }
    }
    if (hasQW && attCntW >= 2) { let d = Math.min(500, (attW * attW) >> 2); if (engineColor === 0) d *= style.aggr; mg += d; }
    if (hasQB && attCntB >= 2) { let d = Math.min(500, (attB * attB) >> 2); if (engineColor === 1) d *= style.aggr; mg -= d; }

    if (phase > 24) phase = 24;
    let score = (mg * phase + eg * (24 - phase)) / 24;

    if (phase <= 6) {
      const diff = (npW + nPW * 100) - (npB + nPB * 100);
      if (diff > 300 && nPB === 0) score += mopUp(bk, wk);
      else if (diff < -300 && nPW === 0) score -= mopUp(wk, bk);
    }
    score += pos.side === 0 ? 12 : -12;
    return (pos.side === 0 ? score : -score) | 0;
  }
  function mopUp(loserK, winnerK) {
    const lr = loserK >> 4, lf = loserK & 7, wr = winnerK >> 4, wf = winnerK & 7;
    const centerDist = Math.max(3 - lr, lr - 4) + Math.max(3 - lf, lf - 4);
    const kd = Math.abs(lr - wr) + Math.abs(lf - wf);
    return centerDist * 12 + (14 - kd) * 5;
  }

  const TT_BITS = 20, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  const ttHi = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int16Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Uint8Array(TT_SIZE);
  const EXACT = 1, LOWER = 2, UPPER = 3;
  function ttStore(pos, depth, flag, score, move, ply) {
    const i = pos.hlo & TT_MASK;
    if (ttFlag[i] && ttHi[i] === pos.hhi && ttDepth[i] > depth && flag !== EXACT) return;
    if (score > MATE - 500) score += ply; else if (score < -MATE + 500) score -= ply;
    ttHi[i] = pos.hhi; ttMove[i] = move; ttScore[i] = score; ttDepth[i] = depth; ttFlag[i] = flag;
  }

  const killers = new Int32Array(MAXPLY * 2);
  const history = new Int32Array(16 * 128);
  const pvTable = new Int32Array(MAXPLY * MAXPLY), pvLen = new Int32Array(MAXPLY);
  const moveBuf = new Int32Array(MAXPLY * 256), scoreBuf = new Int32Array(MAXPLY * 256);
  let nodes = 0, stopTime = 0, stopped = false, nodeLimit = 0;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  function checkTime() {
    if (now() >= stopTime || (nodeLimit && nodes >= nodeLimit)) stopped = true;
  }
  function drawScore(pos) { return pos.side === engineColor ? -style.contempt : style.contempt; }

  function scoreMoves(pos, start, end, ttm, ply) {
    const b = pos.b;
    for (let i = start; i < end; i++) {
      const m = moveBuf[i];
      let s;
      if (m === ttm) s = 2000000;
      else {
        const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, fl = m >> 17;
        if (fl & F_CAP) {
          const victim = (fl & 2) ? PAWN : (b[to] & 7);
          s = 1000000 + MAT_MG[victim] * 10 - MAT_MG[b[from] & 7] / 10;
        } else if (promo) s = 900000 + promo;
        else if (m === killers[ply * 2]) s = 800000;
        else if (m === killers[ply * 2 + 1]) s = 790000;
        else s = history[b[from] * 128 + to];
      }
      scoreBuf[i] = s;
    }
  }
  function pickNext(i, end) {
    let best = i;
    for (let j = i + 1; j < end; j++) if (scoreBuf[j] > scoreBuf[best]) best = j;
    if (best !== i) {
      const tm = moveBuf[i]; moveBuf[i] = moveBuf[best]; moveBuf[best] = tm;
      const ts = scoreBuf[i]; scoreBuf[i] = scoreBuf[best]; scoreBuf[best] = ts;
    }
  }

  function qsearch(pos, alpha, beta, ply) {
    if ((++nodes & 1023) === 0) checkTime();
    if (stopped) return 0;
    pvLen[ply] = ply;
    const stand = evaluate(pos);
    if (ply >= MAXPLY - 1) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    let best = stand;
    const start = ply * 256;
    const end = pos.gen(moveBuf, start, true);
    scoreMoves(pos, start, end, 0, ply);
    const b = pos.b;
    for (let i = start; i < end; i++) {
      pickNext(i, end);
      const m = moveBuf[i];
      const fl = m >> 17, promo = (m >> 14) & 7;
      if (!promo) {
        const victim = (fl & 2) ? PAWN : (b[(m >> 7) & 127] & 7);
        if (stand + MAT_EG[victim] + 200 < alpha) continue;
      }
      if (!pos.make(m)) continue;
      const s = -qsearch(pos, -beta, -alpha, ply + 1);
      pos.unmake();
      if (stopped) return 0;
      if (s > best) {
        best = s;
        if (s > alpha) {
          alpha = s;
          if (s >= beta) return s;
        }
      }
    }
    return best;
  }

  function search(pos, depth, alpha, beta, ply, isPV, allowNull) {
    pvLen[ply] = ply;
    if ((++nodes & 1023) === 0) checkTime();
    if (stopped) return 0;
    const inCheck = pos.inCheck();
    if (inCheck) depth++;
    if (depth <= 0) return qsearch(pos, alpha, beta, ply);
    if (ply > 0) {
      if (pos.half >= 100 || pos.isRepetition()) return drawScore(pos);
      if (alpha < -MATE + ply) alpha = -MATE + ply;
      if (beta > MATE - ply - 1) beta = MATE - ply - 1;
      if (alpha >= beta) return alpha;
    }
    if (ply >= MAXPLY - 2) return evaluate(pos);

    const ti = pos.hlo & TT_MASK;
    let ttm = 0;
    if (ttFlag[ti] && ttHi[ti] === pos.hhi) {
      ttm = ttMove[ti];
      if (!isPV && ttDepth[ti] >= depth) {
        let s = ttScore[ti];
        if (s > MATE - 500) s -= ply; else if (s < -MATE + 500) s += ply;
        const f = ttFlag[ti];
        if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s;
      }
    }

    const staticEval = inCheck ? -INF : evaluate(pos);
    if (!isPV && !inCheck) {
      if (depth <= 3 && staticEval - 110 * depth >= beta && beta < MATE - 500 && beta > -MATE + 500) return staticEval;
      if (allowNull && depth >= 3 && staticEval >= beta && pos.hasNonPawn(pos.side)) {
        const R = 2 + (depth >= 7 ? 1 : 0);
        pos.makeNull();
        const s = -search(pos, depth - 1 - R, -beta, -beta + 1, ply + 1, false, false);
        pos.unmakeNull();
        if (stopped) return 0;
        if (s >= beta) return s >= MATE - 500 ? beta : s;
      }
    }

    const start = ply * 256;
    const end = pos.gen(moveBuf, start, false);
    scoreMoves(pos, start, end, ttm, ply);
    let best = -INF, bestMove = 0, legal = 0;
    const origAlpha = alpha;
    const b = pos.b;
    for (let i = start; i < end; i++) {
      pickNext(i, end);
      const m = moveBuf[i];
      const piece = b[m & 127];
      const isTactical = (m >> 17) & 1 || (m >> 14) & 7;
      if (!isPV && !inCheck && !isTactical && legal > 0 && depth <= 2 && staticEval + 150 * depth < alpha) {
        continue;
      }
      if (!pos.make(m)) continue;
      legal++;
      let s;
      if (legal === 1) {
        s = -search(pos, depth - 1, -beta, -alpha, ply + 1, isPV, true);
      } else {
        let r = 0;
        if (depth >= 3 && legal > 3 && !isTactical && !inCheck && m !== killers[ply * 2] && m !== killers[ply * 2 + 1]) {
          if (!pos.inCheck()) {
            r = 1 + (legal > 8 ? 1 : 0) + (depth >= 8 ? 1 : 0);
            if (isPV) r--;
            if (r > depth - 2) r = depth - 2;
            if (r < 0) r = 0;
          }
        }
        s = -search(pos, depth - 1 - r, -alpha - 1, -alpha, ply + 1, false, true);
        if (s > alpha && r > 0 && !stopped) s = -search(pos, depth - 1, -alpha - 1, -alpha, ply + 1, false, true);
        if (s > alpha && s < beta && !stopped) s = -search(pos, depth - 1, -beta, -alpha, ply + 1, true, true);
      }
      pos.unmake();
      if (stopped) return 0;
      if (s > best) {
        best = s; bestMove = m;
        if (s > alpha) {
          alpha = s;
          const o = ply * MAXPLY;
          pvTable[o + ply] = m;
          const cl = pvLen[ply + 1];
          for (let k = ply + 1; k < cl; k++) pvTable[o + k] = pvTable[(ply + 1) * MAXPLY + k];
          pvLen[ply] = cl > ply + 1 ? cl : ply + 1;
          if (s >= beta) {
            if (!isTactical) {
              if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
              const hi = piece * 128 + ((m >> 7) & 127);
              history[hi] += depth * depth;
              if (history[hi] > 700000) for (let h = 0; h < history.length; h++) history[h] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (legal === 0) {
      if (best === -INF && !inCheck && end > start) {
        for (let i = start; i < end; i++) if (pos.make(moveBuf[i])) { pos.unmake(); return staticEval; }
      }
      return inCheck ? -MATE + ply : drawScore(pos);
    }
    ttStore(pos, depth, best >= beta ? LOWER : best > origAlpha ? EXACT : UPPER, best, bestMove, ply);
    return best;
  }

  function pvFromTable() {
    const res = [];
    for (let k = 1; k < pvLen[1]; k++) res.push(pvTable[MAXPLY + k]);
    return res;
  }

  function rootSearch(pos, rootMoves, depth, excluded) {
    let alpha = -INF, beta = INF, best = -INF, bestM = 0, pv = [];
    let first = true;
    for (const rm of rootMoves) {
      if (excluded.indexOf(rm.m) >= 0) continue;
      pos.make(rm.m);
      let s;
      pvLen[1] = 1;
      if (first) s = -search(pos, depth - 1, -beta, -alpha, 1, true, true);
      else {
        s = -search(pos, depth - 1, -alpha - 1, -alpha, 1, false, true);
        if (s > alpha && !stopped) s = -search(pos, depth - 1, -beta, -alpha, 1, true, true);
      }
      pos.unmake();
      if (stopped) break;
      first = false;
      rm.score = s;
      if (s > best) { best = s; bestM = rm.m; pv = [rm.m].concat(pvFromTable()); alpha = s; }
    }
    return { move: bestM, score: best, pv };
  }

  function toLine(r) {
    const s = r.score;
    let mate = null;
    if (s > MATE - 500) mate = Math.ceil((MATE - s) / 2);
    else if (s < -MATE + 500) mate = -Math.ceil((MATE + s) / 2);
    return { score: s, mate, pv: r.pv.map(Core.moveToUci) };
  }

  function legalRootMoves(pos) {
    return pos.legalMoves().map(m => ({ m, score: -INF }));
  }

  // Elo -> Suchparameter (geschätzt, nicht gemessen!)
  function weakenFor(elo) {
    if (!elo || elo >= 2300) return null;
    const depth = elo < 600 ? 1 : elo < 900 ? 2 : elo < 1200 ? 3 : elo < 1500 ? 4 : elo < 1800 ? 5 : elo < 2050 ? 6 : 8;
    const T = Math.max(0, (2250 - elo) / 1850 * 260);
    const blunder = Math.max(0, (1500 - elo) / 1100 * 0.22);
    return { depth, T, blunder };
  }

  function think(pos, opts) {
    opts = opts || {};
    const t0 = now();
    nodes = 0; stopped = false;
    stopTime = t0 + (opts.timeMs || 1000);
    nodeLimit = opts.nodes || 0;
    style = Object.assign({ aggr: 1.0, mobility: 1.0, contempt: 0, endgame: 1.0 }, opts.style || {});
    engineColor = pos.side;
    killers.fill(0);
    for (let h = 0; h < history.length; h++) history[h] >>= 3;

    const rootMoves = legalRootMoves(pos);
    if (!rootMoves.length) return { bestmove: null, lines: [], depth: 0, nodes: 0 };
    const weak = weakenFor(opts.elo);
    const maxDepth = Math.min(opts.depth || 64, weak ? weak.depth : 64);
    const multipv = Math.max(1, Math.min(opts.multipv || 1, rootMoves.length));

    let lines = [];
    let doneDepth = 0;
    for (let depth = 1; depth <= maxDepth && depth < MAXPLY - 4; depth++) {
      const excluded = [];
      const newLines = [];
      for (let k = 0; k < multipv; k++) {
        const r = rootSearch(pos, rootMoves, depth, excluded);
        if (stopped) { if (r.move && k === 0 && lines.length === 0) newLines.push(r); break; }
        newLines.push(r); excluded.push(r.move);
      }
      if (newLines.length === multipv || (lines.length === 0 && newLines.length)) {
        newLines.sort((a, b) => b.score - a.score);
        lines = newLines.map(toLine);
        doneDepth = depth;
        const order = newLines.map(x => x.move);
        rootMoves.sort((a, b) => {
          const ia = order.indexOf(a.m), ib = order.indexOf(b.m);
          if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
          return b.score - a.score;
        });
        if (opts.onInfo) opts.onInfo({ depth, lines, nodes, timeMs: Math.round(now() - t0), nps: Math.round(nodes / Math.max(1, now() - t0) * 1000) });
      }
      if (stopped) break;
      const used = now() - t0;
      if (!opts.infinite && !weak && used > (opts.timeMs || 1000) * 0.5) break;
      if (lines[0] && lines[0].mate !== null && depth > Math.abs(lines[0].mate) * 2 + 2 && !opts.infinite) break;
      if (rootMoves.length === 1 && !opts.analysis && depth >= 2) break;
    }

    let best = lines[0] ? lines[0].pv[0] : Core.moveToUci(rootMoves[0].m);
    if (weak && rootMoves.length > 1) {
      stopped = false;
      stopTime = now() + Math.max(200, (opts.timeMs || 1000));
      const d = Math.max(1, doneDepth);
      const scored = [];
      for (const rm of rootMoves) {
        pos.make(rm.m);
        const s = -search(pos, d - 1, -INF, INF, 1, true, true);
        pos.unmake();
        if (stopped) break;
        scored.push({ m: rm.m, s });
      }
      if (!stopped && scored.length) {
        scored.sort((a, b) => b.s - a.s);
        const top = scored[0].s;
        let pick = scored[0];
        if (Math.random() < weak.blunder) {
          const half = scored.slice(0, Math.max(2, Math.ceil(scored.length / 2))).filter(x => x.s > -MATE + 500 || x === scored[0]);
          pick = half[Math.floor(Math.random() * half.length)];
        } else if (weak.T > 0) {
          let sum = 0; const ws = scored.map(x => { const w = Math.exp(Math.max(-30, (Math.max(-2000, x.s) - Math.max(-2000, top)) / weak.T)); sum += w; return w; });
          let rnd = Math.random() * sum;
          for (let i = 0; i < scored.length; i++) { rnd -= ws[i]; if (rnd <= 0) { pick = scored[i]; break; } }
        }
        best = Core.moveToUci(pick.m);
      }
    }
    return { bestmove: best, lines, depth: doneDepth, nodes, timeMs: Math.round(now() - t0) };
  }

  function clear() { ttFlag.fill(0); history.fill(0); killers.fill(0); }
  function evalOnly(pos) { style = { aggr: 1, mobility: 1, contempt: 0, endgame: 1 }; return evaluate(pos); }

  return { think, clear, evalOnly, MATE };
}

/* Worker-Kleber: läuft im Web-Worker */
function bennyWorkerMain() {
  const Core = ChessCore();
  const Eng = BennyEngine(Core);
  self.onmessage = function (e) {
    const msg = e.data;
    if (msg.cmd === 'search') {
      try {
        const pos = Core.Position.fromFen(msg.fen);
        for (const u of (msg.moves || [])) pos.makeUci(u);
        const opts = Object.assign({}, msg.opts, {
          onInfo: (info) => self.postMessage(Object.assign({ type: 'info', id: msg.id }, info))
        });
        const res = Eng.think(pos, opts);
        self.postMessage(Object.assign({ type: 'done', id: msg.id }, res));
      } catch (err) {
        self.postMessage({ type: 'error', id: msg.id, message: String(err && err.stack || err) });
      }
    } else if (msg.cmd === 'clear') {
      Eng.clear();
    } else if (msg.cmd === 'ping') {
      self.postMessage({ type: 'pong' });
    }
  };
  self.postMessage({ type: 'ready' });
}
