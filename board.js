/* ============================================================
   Brett-Darstellung: Figuren (eigene SVGs), Drag & Drop,
   Klick-Ziehen, Markierungen, Pfeile, Editor-Modus
   ============================================================ */
const PIECE_PATHS = {
  base: '<rect x="9.5" y="36" width="26" height="5" rx="2"/>',
  1: '<circle cx="22.5" cy="13.5" r="5.2"/><path d="M16.5 35 C16.5 28 19 24 20.4 20.5 L24.6 20.5 C26 24 28.5 28 28.5 35 Z"/><ellipse cx="22.5" cy="20.3" rx="5.6" ry="1.9"/>',
  2: '<path d="M13.5 35.5 L32 35.5 C32.5 29 31 24.5 28.5 21 C33 22.5 36 19 35 14.5 C34 9.5 29 6 23 6 L21.5 2.8 L19.4 7 C15.5 8.5 12.5 12 10.8 16.5 C9.2 20.5 8.6 24.5 10.6 25.8 C12.4 27 14.6 25.4 16.6 23.2 C18.4 22 20.4 21.2 22.4 21 C17.6 25 13.8 29.5 13.5 35.5 Z"/><circle class="dt" cx="22" cy="12" r="1.4"/>',
  3: '<path d="M15 35 C16 30.5 18 28 20 26.2 L25 26.2 C27 28 29 30.5 30 35 Z"/><rect x="17.5" y="23" width="10" height="3.4" rx="1.2"/><path d="M22.5 8 C16.8 12.8 15.8 18 18 23 L27 23 C29.2 18 28.2 12.8 22.5 8 Z"/><circle cx="22.5" cy="6.4" r="2.2"/><path class="ln" d="M20.6 16.6 L25.2 12.6"/>',
  4: '<path d="M12.5 35.5 L32.5 35.5 L30.5 30.5 L14.5 30.5 Z"/><rect x="15" y="16" width="15" height="14.5"/><path d="M12 9 L16.2 9 L16.2 12.2 L20.2 12.2 L20.2 9 L24.8 9 L24.8 12.2 L28.8 12.2 L28.8 9 L33 9 L33 16.5 L12 16.5 Z"/><path class="ln" d="M15 16.5 L30 16.5 M15 30.5 L30 30.5"/>',
  5: '<path d="M12 35 L33 35 L35.2 14.5 L29.6 25.5 L28.2 11 L24 24 L22.5 9 L21 24 L16.8 11 L15.4 25.5 L9.8 14.5 Z"/><circle cx="9.8" cy="12.6" r="2.3"/><circle cx="16.8" cy="9.2" r="2.3"/><circle cx="22.5" cy="7.2" r="2.3"/><circle cx="28.2" cy="9.2" r="2.3"/><circle cx="35.2" cy="12.6" r="2.3"/><path class="ln" d="M12.8 30.5 L32.2 30.5"/>',
  6: '<path d="M12.5 35 L32.5 35 C34.5 29 37 22.5 31.5 19.2 C28.2 17.2 25.2 19.4 22.5 23.5 C19.8 19.4 16.8 17.2 13.5 19.2 C8 22.5 10.5 29 12.5 35 Z"/><path d="M22.5 23.5 C20.5 20 20.5 16.5 22.5 14.5 C24.5 16.5 24.5 20 22.5 23.5 Z"/><rect x="21.3" y="4" width="2.4" height="10"/><rect x="18.3" y="6.8" width="8.4" height="2.4"/><path class="ln" d="M12.8 30.5 L32.2 30.5"/>',
};
function pieceSvg(p) {
  const t = p & 7, black = (p >> 3) === 1;
  const fill = black ? '#262a33' : '#fbfbf8';
  const stroke = black ? '#0b0d12' : '#2a2d35';
  const detail = black ? '#d9dde6' : '#2a2d35';
  return `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg"><g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round">${PIECE_PATHS.base}${PIECE_PATHS[t]}</g>`
    + `<style>.ln{fill:none;stroke:${detail};stroke-width:1.3}.dt{fill:${detail};stroke:none}</style></svg>`;
}

class BoardView {
  constructor(el) {
    this.el = el;
    this.flipped = false;
    this.pieces = new Map();
    this.selected = -1;
    this.targets = [];
    this.editor = false;
    this.showDots = true;
    this.canPick = () => false;
    this.legalTargets = () => [];
    this.onUserMove = () => { };
    this.onEditorClick = () => { };
    this._build();
    this._bindInput();
  }
  _build() {
    this.el.innerHTML = '';
    this.sqEls = {};
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const sq = r * 16 + f;
      const d = document.createElement('div');
      d.className = 'sq ' + ((r + f) % 2 ? 'l' : 'd');
      d.dataset.sq = sq;
      this.el.appendChild(d);
      this.sqEls[sq] = d;
    }
    this.dotLayer = document.createElement('div');
    this.el.appendChild(this.dotLayer);
    this.arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arrowSvg.setAttribute('class', 'arrows');
    this.arrowSvg.setAttribute('viewBox', '0 0 8 8');
    this.el.appendChild(this.arrowSvg);
    this.badgeLayer = document.createElement('div');
    this.el.appendChild(this.badgeLayer);
    this._layoutSquares();
  }
  _xy(sq) {
    const f = sq & 7, r = sq >> 4;
    return this.flipped ? [7 - f, r] : [f, 7 - r];
  }
  _layoutSquares() {
    for (const sq in this.sqEls) {
      const [x, y] = this._xy(+sq);
      const d = this.sqEls[sq];
      d.style.left = (x * 12.5) + '%'; d.style.top = (y * 12.5) + '%';
      d.innerHTML = '';
      const f = sq & 7, r = sq >> 4;
      if (x === 0) d.insertAdjacentHTML('beforeend', `<span class="coord r">${r + 1}</span>`);
      if (y === 7) d.insertAdjacentHTML('beforeend', `<span class="coord f">${'abcdefgh'[f]}</span>`);
    }
  }
  setFlipped(v) {
    this.flipped = v;
    this._layoutSquares();
    this.el.classList.add('no-anim');
    for (const [sq, el] of this.pieces) this._place(el, sq);
    void this.el.offsetWidth;
    this.el.classList.remove('no-anim');
    this._redrawMarks();
  }
  _place(el, sq) {
    const [x, y] = this._xy(sq);
    el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  }
  _makePiece(p, sq) {
    const el = document.createElement('div');
    el.className = 'piece';
    el.dataset.p = p;
    el.innerHTML = pieceSvg(p);
    this._place(el, sq);
    this.el.appendChild(el);
    return el;
  }
  sync(board, move, animate = true) {
    if (!animate) this.el.classList.add('no-anim');
    if (move && animate) {
      const { from, to, flags } = move;
      const el = this.pieces.get(from);
      const victim = this.pieces.get(to);
      if (victim && victim !== el) { this._remove(victim); this.pieces.delete(to); }
      if (flags & 2) {
        const cs = to + (from < to ? -16 : 16);
        const v = this.pieces.get(cs); if (v) { this._remove(v); this.pieces.delete(cs); }
      }
      if (el) { this.pieces.delete(from); this.pieces.set(to, el); this._place(el, to); }
      if (flags & 4) {
        const rf = to > from ? from + 3 : from - 4, rt = to > from ? from + 1 : from - 1;
        const rk = this.pieces.get(rf);
        if (rk) { this.pieces.delete(rf); this.pieces.set(rt, rk); this._place(rk, rt); }
      }
    }
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const sq = r * 16 + f, p = board[sq];
      let el = this.pieces.get(sq);
      if (el && +el.dataset.p !== p) {
        if (p) { el.dataset.p = p; el.innerHTML = pieceSvg(p); }
        else { this._remove(el); this.pieces.delete(sq); el = null; }
      }
      if (!el && p) this.pieces.set(sq, this._makePiece(p, sq));
      else if (el) { el.classList.remove('drag'); this._place(el, sq); }
    }
    if (!animate) { void this.el.offsetWidth; this.el.classList.remove('no-anim'); }
  }
  _remove(el) {
    el.classList.add('fade');
    setTimeout(() => el.remove(), 160);
  }
  setLast(from, to) { this.last = from >= 0 ? [from, to] : null; this._redrawMarks(); }
  setCheck(sq) { this.check = sq; this._redrawMarks(); }
  select(sq) {
    this.selected = sq;
    this.targets = sq >= 0 ? this.legalTargets(sq) : [];
    this._redrawMarks();
  }
  _redrawMarks() {
    for (const sq in this.sqEls) this.sqEls[sq].classList.remove('last', 'sel', 'check', 'hover');
    if (this.last) { this.sqEls[this.last[0]].classList.add('last'); this.sqEls[this.last[1]].classList.add('last'); }
    if (this.selected >= 0) this.sqEls[this.selected].classList.add('sel');
    if (this.check >= 0 && this.sqEls[this.check]) this.sqEls[this.check].classList.add('check');
    this.dotLayer.innerHTML = '';
    if (this.showDots) for (const t of this.targets) {
      const d = document.createElement('div');
      d.className = 'dot' + (t.cap ? ' cap' : '');
      const [x, y] = this._xy(t.to);
      d.style.left = x * 12.5 + '%'; d.style.top = y * 12.5 + '%';
      this.dotLayer.appendChild(d);
    }
    this._drawArrows();
    this._drawBadges();
  }
  setArrows(list) { this.arrows = list || []; this._drawArrows(); }
  _drawArrows() {
    const list = this.arrows || [];
    let html = '';
    list.forEach((a) => {
      const [x1, y1] = this._xy(a.from), [x2, y2] = this._xy(a.to);
      const cx1 = x1 + .5, cy1 = y1 + .5, cx2 = x2 + .5, cy2 = y2 + .5;
      const dx = cx2 - cx1, dy = cy2 - cy1, len = Math.hypot(dx, dy);
      if (!len) return;
      const ux = dx / len, uy = dy / len;
      const w = a.width || .16, head = w * 2.4;
      const ex = cx2 - ux * head, ey = cy2 - uy * head;
      const sx = cx1 + ux * .25, sy = cy1 + uy * .25;
      const px = -uy, py = ux;
      const col = a.color || 'rgba(80,190,120,.85)';
      html += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" ${a.dash ? 'stroke-dasharray="0.18 0.14"' : ''}/>`;
      html += `<polygon points="${cx2 - ux * .08},${cy2 - uy * .08} ${ex + px * head * .62},${ey + py * head * .62} ${ex - px * head * .62},${ey - py * head * .62}" fill="${col}"/>`;
    });
    this.arrowSvg.innerHTML = html;
  }
  setBadge(sq, text, color) { this.badge = sq >= 0 ? { sq, text, color } : null; this._drawBadges(); }
  _drawBadges() {
    this.badgeLayer.innerHTML = '';
    if (!this.badge) return;
    const [x, y] = this._xy(this.badge.sq);
    const d = document.createElement('div');
    d.className = 'badge-sq';
    d.textContent = this.badge.text;
    d.style.background = this.badge.color;
    d.style.left = ((x + 1) * 12.5 - 4.5) + '%'; d.style.top = (y * 12.5 - 1.5) + '%';
    this.badgeLayer.appendChild(d);
  }
  _sqFromPoint(cx, cy) {
    const r = this.el.getBoundingClientRect();
    const x = Math.floor((cx - r.left) / r.width * 8), y = Math.floor((cy - r.top) / r.height * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return -1;
    const f = this.flipped ? 7 - x : x, rank = this.flipped ? y : 7 - y;
    return rank * 16 + f;
  }
  _bindInput() {
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.el.addEventListener('pointerdown', (e) => {
      const sq = this._sqFromPoint(e.clientX, e.clientY);
      if (sq < 0) return;
      if (this.editor) { this.onEditorClick(sq, e.button === 2); return; }
      if (e.button === 2) { this.select(-1); return; }
      if (this.selected >= 0 && this.targets.some(t => t.to === sq)) {
        const from = this.selected; this.select(-1); this.onUserMove(from, sq); return;
      }
      if (this.canPick(sq)) {
        this.select(sq);
        const el = this.pieces.get(sq);
        if (el) {
          this.drag = { from: sq, el, startX: e.clientX, startY: e.clientY, moved: false };
          this.el.setPointerCapture(e.pointerId);
        }
      } else this.select(-1);
    });
    this.el.addEventListener('pointermove', (e) => {
      const d = this.drag; if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
      d.moved = true;
      const r = this.el.getBoundingClientRect(), s = r.width / 8;
      d.el.classList.add('drag');
      d.el.style.transform = `translate(${e.clientX - r.left - s / 2}px, ${e.clientY - r.top - s / 2}px)`;
      const sq = this._sqFromPoint(e.clientX, e.clientY);
      if (d.hover !== sq) {
        if (d.hover >= 0 && this.sqEls[d.hover]) this.sqEls[d.hover].classList.remove('hover');
        d.hover = sq;
        if (sq >= 0 && this.targets.some(t => t.to === sq)) this.sqEls[sq].classList.add('hover');
      }
    });
    const end = (e) => {
      const d = this.drag; if (!d) return;
      this.drag = null;
      if (d.hover >= 0 && this.sqEls[d.hover]) this.sqEls[d.hover].classList.remove('hover');
      d.el.classList.remove('drag');
      if (!d.moved) return;
      const sq = this._sqFromPoint(e.clientX, e.clientY);
      if (sq >= 0 && sq !== d.from && this.targets.some(t => t.to === sq)) {
        this.el.classList.add('no-anim');
        this._place(d.el, sq);
        void this.el.offsetWidth;
        this.el.classList.remove('no-anim');
        this.select(-1);
        this.onUserMove(d.from, sq, true);
      } else {
        this._place(d.el, d.from);
      }
    };
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
  }
}
