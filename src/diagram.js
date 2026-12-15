/*
 * diagram.js — the lesson picture: nodes on a grid, curved links, and a moving packet.
 * All sizes live in a fixed 1000x560 logical stage that is scaled to fit its container.
 */
import { kindInfo, iconSvg } from './icons.js';

const W = 760, H = 450;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class DiagramView {
  constructor(mount) {
    this.root = document.createElement('div');
    this.root.className = 'dg-viewport';
    this.stage = document.createElement('div');
    this.stage.className = 'dg-stage';
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'dg-edges');
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.svg.setAttribute('aria-hidden', 'true');
    this.nodesEl = document.createElement('div');
    this.nodesEl.className = 'dg-nodes';
    this.packetEl = document.createElement('div');
    this.packetEl.className = 'dg-packet';
    this.packetEl.innerHTML = '<span class="dg-packet-label"></span><span class="dg-packet-dot"></span>';
    this.labelEl = this.packetEl.querySelector('.dg-packet-label');
    this.stage.append(this.svg, this.nodesEl, this.packetEl);
    this.root.append(this.stage);
    mount.append(this.root);
    this.nodes = new Map();
    this.edges = [];
    this.raf = 0;
    this.lesson = null;
    this.step = 0;
    new ResizeObserver(() => this._resize()).observe(this.root);
  }

  _resize() {
    const w = Math.max(240, this.root.clientWidth || 640);
    const s = w / W;
    this.stage.style.transform = `scale(${s})`;
    this.root.style.height = `${Math.round(H * s)}px`;
  }

  setLesson(lesson) {
    cancelAnimationFrame(this.raf);
    this.lesson = lesson;
    this.step = 0;
    this.nodes.clear();
    this.edges = [];
    this.svg.innerHTML = '';
    this.nodesEl.innerHTML = '';
    this.packetEl.classList.remove('on');
    const dg = lesson && lesson.diagram;
    if (!dg || !dg.nodes || !dg.nodes.length) return;

    const nodes = dg.nodes;
    const cols = [...new Set(nodes.map((n) => n.col))].sort((a, b) => a - b);
    const rows = [...new Set(nodes.map((n) => n.row))].sort((a, b) => a - b);
    const nC = Math.max(1, cols.length), nR = Math.max(1, rows.length);
    const mx = 22, my = 22;
    const cw = (W - mx * 2) / nC, ch = (H - my * 2) / nR;
    const nw = Math.min(198, cw - 12);
    const nh = 76;

    for (const n of nodes) {
      const cx = mx + cw * (cols.indexOf(n.col) + 0.5);
      const cy = my + ch * (rows.indexOf(n.row) + 0.5);
      const info = kindInfo(n.kind);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `dg-node grp-${info.group}`;
      el.dataset.id = n.id;
      el.style.width = `${nw}px`;
      el.style.left = `${cx - nw / 2}px`;
      el.style.top = `${cy - nh / 2}px`;
      el.innerHTML = `<span class="dg-ico">${iconSvg(info.icon)}</span><span class="dg-txt"><b>${esc(n.label)}</b>${n.sub ? `<i>${esc(n.sub)}</i>` : ''}</span>`;
      el.title = n.label + (n.sub ? ' - ' + n.sub : '');
      this.nodesEl.append(el);
      this.nodes.set(n.id, { ...n, cx, cy, w: nw, h: nh, el });
    }

    const seen = new Set();
    for (const pair of dg.links || []) {
      const a = pair[0], b = pair[1];
      const A = this.nodes.get(a), B = this.nodes.get(b);
      if (!A || !B) continue;
      const key = [a, b].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const geo = this._edgeGeometry(A, B);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', this._d(geo));
      path.setAttribute('class', 'dg-edge');
      path.dataset.key = key;
      this.svg.append(path);
      this.edges.push({ key, a, b, geo, path });
    }

    this._resize();
    requestAnimationFrame(() => this._resize());
  }

  _edgeGeometry(A, B) {
    const dx = B.cx - A.cx, dy = B.cy - A.cy;
    const clip = (n, tx, ty) => {
      const t = Math.min((n.w / 2 + 12) / Math.max(1e-3, Math.abs(tx)), (n.h / 2 + 12) / Math.max(1e-3, Math.abs(ty)));
      return { x: n.cx + tx * t, y: n.cy + ty * t };
    };
    const s = clip(A, dx, dy);
    const e = clip(B, -dx, -dy);
    const ex = e.x - s.x, ey = e.y - s.y;
    let c1, c2;
    if (Math.abs(ex) >= Math.abs(ey)) {
      c1 = { x: s.x + ex * 0.5, y: s.y };
      c2 = { x: e.x - ex * 0.5, y: e.y };
    } else {
      c1 = { x: s.x, y: s.y + ey * 0.5 };
      c2 = { x: e.x, y: e.y - ey * 0.5 };
    }
    return { s, c1, c2, e };
  }

  _d(g) {
    return `M ${g.s.x.toFixed(1)} ${g.s.y.toFixed(1)} C ${g.c1.x.toFixed(1)} ${g.c1.y.toFixed(1)}, ${g.c2.x.toFixed(1)} ${g.c2.y.toFixed(1)}, ${g.e.x.toFixed(1)} ${g.e.y.toFixed(1)}`;
  }

  gotoStep(i, { instant = false } = {}) {
    this.step = i;
    const dg = this.lesson && this.lesson.diagram;
    if (!dg) return;
    const beat = (dg.beats && dg.beats[i]) || {};
    const focus = new Set((beat.focus || []).filter((id) => this.nodes.has(id)));
    for (const [id, n] of this.nodes) {
      n.el.classList.toggle('is-focus', focus.has(id));
      n.el.classList.toggle('is-dim', focus.size > 0 && !focus.has(id));
    }
    const p = beat.packet && this.nodes.has(beat.packet.from) && this.nodes.has(beat.packet.to) && beat.packet.from !== beat.packet.to ? beat.packet : null;
    for (const e of this.edges) {
      const hot = (focus.size > 0 && focus.has(e.a) && focus.has(e.b)) || (p && ((e.a === p.from && e.b === p.to) || (e.a === p.to && e.b === p.from)));
      e.path.classList.toggle('hot', !!hot);
    }
    this._animatePacket(p, instant);
  }

  _animatePacket(p, instant) {
    cancelAnimationFrame(this.raf);
    if (!p) { this.packetEl.classList.remove('on'); return; }
    const A = this.nodes.get(p.from), B = this.nodes.get(p.to);
    const geo = this._edgeGeometry(A, B);
    const rev = this.edges.some((e) => e.a === p.to && e.b === p.from) && !this.edges.some((e) => e.a === p.from && e.b === p.to);
    const P0 = rev ? geo.e : geo.s, P1 = rev ? geo.c2 : geo.c1, P2 = rev ? geo.c1 : geo.c2, P3 = rev ? geo.s : geo.e;
    const bez = (t) => {
      const u = 1 - t;
      return {
        x: u * u * u * P0.x + 3 * u * u * t * P1.x + 3 * u * t * t * P2.x + t * t * t * P3.x,
        y: u * u * u * P0.y + 3 * u * u * t * P1.y + 3 * u * t * t * P2.y + t * t * t * P3.y,
      };
    };
    this.labelEl.textContent = p.label || '';
    this.labelEl.style.display = p.label ? '' : 'none';
    this.packetEl.classList.add('on');
    const setP = (pt) => { this.packetEl.style.transform = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px)`; };

    if (instant) { setP(bez(0.55)); return; }

    const t0 = performance.now();
    const delay = 120, dur = 1050;
    const tick = (now) => {
      const raw = clamp((now - t0 - delay) / dur, 0, 1);
      setP(bez(easeInOut(raw)));
      if (raw < 1) this.raf = requestAnimationFrame(tick);
    };
    setP(bez(0));
    this.raf = requestAnimationFrame(tick);
  }

  replay() {
    const dg = this.lesson && this.lesson.diagram;
    const beat = (dg && dg.beats && dg.beats[this.step]) || {};
    if (beat.packet) this._animatePacket(beat.packet, false);
  }
}
