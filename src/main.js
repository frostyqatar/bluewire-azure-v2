/*
 * Bluewire v2 — Azure, explained simply.
 * Lesson player: sidebar outline, home, lesson page with step-by-step diagram, quiz, search.
 */
import course from './data/course.json';
import { DiagramView } from './diagram.js';
import { iconSvg } from './icons.js';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/fraunces/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import './styles.css';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function md(s) {
  let t = esc(s);
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return t;
}
const paras = (s) => String(s || '').split(/\n{2,}/).map((p) => `<p>${md(p.replace(/\n+/g, ' '))}</p>`).join('');
const shortTitle = (t) => { const s = String(t || ''); const c = s.indexOf(':'); const base = c > 14 ? s.slice(0, c) : s; return base.length > 38 ? base.slice(0, 36).trim() + '…' : base; };

const store = {
  get(k, f) { try { const raw = localStorage.getItem('bw2:' + k); return raw == null ? f : JSON.parse(raw); } catch { return f; } },
  set(k, v) { try { localStorage.setItem('bw2:' + k, JSON.stringify(v)); } catch { /* ignore */ } },
};

/* ---------- data ---------- */
const mods = course.modules;
const flat = [];
mods.forEach((m, mi) => m.lessons.forEach((l, ti) => flat.push({ mi, ti, m, l })));
const TOTAL = flat.length;
const lessonAt = (mi, ti) => (mods[mi] && mods[mi].lessons ? mods[mi].lessons[ti] || null : null);
function neighbors(mi, ti) {
  const idx = flat.findIndex((x) => x.mi === mi && x.ti === ti);
  return { idx, prev: idx > 0 ? flat[idx - 1] : null, next: idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : null };
}

const S = {
  view: 'home', mi: -1, ti: -1, step: 0,
  done: new Set(store.get('done', [])),
  openMods: new Set(),
  quizPick: null,
  diagram: null,
  palItems: [], palIdx: 0,
};

/* ---------- shell ---------- */
function buildShell() {
  $('#app').innerHTML = `
    <header class="topbar">
      <button class="icon-btn outline-toggle" id="btnOutline" type="button" aria-label="Open course outline">${iconSvg('menu')}</button>
      <a class="brand" href="#/" id="brandLink" aria-label="Bluewire home">
        <span class="brand-mark">${iconSvg('spark')}</span>
        <span class="brand-name">Bluewire</span>
        <span class="brand-tag">Azure, explained simply</span>
      </a>
      <div class="top-crumb" id="topCrumb"></div>
      <div class="top-actions">
        <button class="search-btn" id="btnSearch" type="button">${iconSvg('search')}<span>Search lessons</span><kbd>Ctrl K</kbd></button>
        <div class="top-progress" title="Lessons completed">
          <span class="tp-label"><b id="tpDone">0</b> / <span id="tpTotal">0</span> learned</span>
          <span class="tp-track"><i id="tpFill"></i></span>
        </div>
      </div>
    </header>
    <div class="shell">
      <aside class="sidebar" id="sidebar" aria-label="Course outline">
        <div class="side-top"><button class="side-home" id="btnHome" type="button">${iconSvg('home')}<span>All modules</span></button></div>
        <div class="side-head"><span>Course outline</span><b id="sideMeta"></b></div>
        <nav class="outline" id="outline"></nav>
      </aside>
      <div class="side-backdrop" id="sideBackdrop"></div>
      <main class="main" id="main" tabindex="-1"></main>
    </div>
    <div class="palette" id="palette" hidden>
      <div class="pal-backdrop" data-pal-close></div>
      <div class="pal-card" role="dialog" aria-label="Search lessons">
        <div class="pal-top">${iconSvg('search')}<input id="palInput" type="text" placeholder="Search lessons and modules..." autocomplete="off" spellcheck="false" /><kbd>Esc</kbd></div>
        <div class="pal-results" id="palResults"></div>
      </div>
    </div>`;
}

function updateCrumb() {
  const el = $('#topCrumb');
  if (!el) return;
  if (S.view === 'lesson' && S.mi >= 0) {
    const m = mods[S.mi], l = lessonAt(S.mi, S.ti);
    el.innerHTML = `<span class="tc-dot"></span><span>Module ${m.n}</span><i>/</i><b>${esc(shortTitle(l ? l.title : m.title))}</b>`;
  } else {
    el.innerHTML = `<span>All modules</span>`;
  }
}

function updateProgress() {
  const n = S.done.size;
  const pct = TOTAL ? Math.round((n / TOTAL) * 100) : 0;
  const td = $('#tpDone'), tt = $('#tpTotal'), tf = $('#tpFill'), sm = $('#sideMeta');
  if (td) td.textContent = n;
  if (tt) tt.textContent = TOTAL;
  if (tf) tf.style.width = pct + '%';
  if (sm) sm.textContent = `${mods.length} modules · ${TOTAL} lessons`;
}

/* ---------- outline ---------- */
function renderOutline() {
  if (S.mi >= 0) S.openMods.add(S.mi);
  const html = mods.map((m, mi) => {
    const total = m.lessons.length;
    const done = m.lessons.filter((l) => S.done.has(l.id)).length;
    const open = S.openMods.has(mi);
    const cur = mi === S.mi && S.view === 'lesson';
    let inner = '';
    if (open) {
      inner = total
        ? `<ol class="ol-list">${m.lessons.map((l, ti) => {
            const d = S.done.has(l.id), on = cur && ti === S.ti;
            return `<li><button type="button" class="ol-item${on ? ' is-on' : ''}${d ? ' is-done' : ''}" data-lesson="${mi}:${ti}"><span class="ol-dot">${d ? iconSvg('check') : ti + 1}</span><span class="ol-t">${esc(l.title)}</span></button></li>`;
          }).join('')}</ol>`
        : `<div class="ol-empty">Lessons are on their way.</div>`;
    }
    return `<div class="ol-mod${open ? ' is-open' : ''}${cur ? ' is-current' : ''}">
      <button type="button" class="ol-modhead" data-mod="${mi}" aria-expanded="${open}">
        <span class="ol-num">${String(m.n).padStart(2, '0')}</span>
        <span class="ol-mt"><b>${esc(m.title)}</b><i>${total ? `${done}/${total} learned` : 'soon'}</i></span>
        <span class="ol-chev">${iconSvg('chevron')}</span>
      </button>${inner}
    </div>`;
  }).join('');
  const ol = $('#outline');
  if (ol) ol.innerHTML = html;
  updateProgress();
}

function scrollOutlineToActive() {
  const on = $('#outline .ol-item.is-on');
  if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
}

/* ---------- home ---------- */
function modCard(m, mi) {
  const total = m.lessons.length;
  const done = m.lessons.filter((l) => S.done.has(l.id)).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const firstUndone = m.lessons.findIndex((l) => !S.done.has(l.id));
  const target = firstUndone < 0 ? 0 : firstUndone;
  const disabled = !total;
  return `<button type="button" class="mod-card${disabled ? ' is-disabled' : ''}${done && done === total ? ' is-done' : ''}" data-mod-open="${mi}:${target}" ${disabled ? 'disabled' : ''}>
    <div class="mc-top"><span class="mc-num">${String(m.n).padStart(2, '0')}</span><span class="mc-count">${total ? `${done}/${total} learned` : 'coming soon'}</span></div>
    <h3>${esc(m.title)}</h3>
    <p>${esc(m.blurb)}</p>
    <div class="mc-bar"><i style="width:${pct}%"></i></div>
    <span class="mc-cta">${done ? (done === total ? 'Review module' : 'Keep going') : 'Open module'} ${iconSvg('arrowRight')}</span>
  </button>`;
}

function renderHome() {
  S.view = 'home'; S.mi = -1; S.ti = -1;
  document.title = 'Bluewire — Azure, explained simply';
  closeSidebar(); closePalette();
  const last = store.get('last', null);
  const lastL = last ? flat.find((x) => x.mi === last.mi && x.ti === last.ti) : null;
  const first = flat[0] || null;
  const done = S.done.size;
  $('#main').innerHTML = `<div class="home">
    <section class="hero">
      <div class="hero-kicker">${iconSvg('spark')} ${mods.length} modules <i>·</i> ${TOTAL} lessons <i>·</i> zero jargon</div>
      <h1>Azure, explained like <em>you've never touched it.</em></h1>
      <p class="hero-sub">Every lesson starts with one plain sentence, an everyday analogy, and a picture that plays out step by step. No prior cloud experience needed.</p>
      <div class="hero-cta">
        ${lastL ? `<button type="button" class="btn primary big" data-continue>Continue: ${esc(shortTitle(lastL.l.title))} ${iconSvg('arrowRight')}</button>` : (first ? `<button type="button" class="btn primary big" data-start>Start learning ${iconSvg('arrowRight')}</button>` : '')}
        ${lastL && first ? `<button type="button" class="btn ghost big" data-start>Start from the beginning</button>` : ''}
      </div>
      <div class="hero-stats">
        <div><b>${mods.length}</b><span>modules</span></div>
        <div><b>${TOTAL}</b><span>lessons</span></div>
        <div><b>${done}</b><span>learned so far</span></div>
      </div>
    </section>
    <section class="home-mods">
      <div class="home-mods-head"><h2>All modules</h2><span>Pick a module and start. Each lesson takes about five minutes.</span></div>
      <div class="mods-grid">${mods.map((m, mi) => modCard(m, mi)).join('')}</div>
    </section>
  </div>`;
  renderOutline();
  updateCrumb();
}

function goHome(push = true) {
  renderHome();
  if (push) { try { history.pushState(null, '', '#/'); } catch { /* ignore */ } }
  const main = $('#main'); if (main) main.scrollTop = 0;
}

/* ---------- lesson ---------- */
function quizHTML(q) {
  const L = q.letters && q.letters.length ? q.letters : ['A', 'B', 'C', 'D'];
  return `<section class="card quiz" id="quizCard">
    <div class="quiz-head"><span class="kicker">Quick check</span><span class="quiz-tag">One question - no pressure</span></div>
    <h3>${md(q.q)}</h3>
    <div class="quiz-opts">${q.opts.map((o, i) => `<button type="button" class="qopt" data-q="${i}"><span class="qk">${esc(L[i] || String.fromCharCode(65 + i))}</span><span class="qt">${md(o)}</span></button>`).join('')}</div>
    <div class="quiz-why" id="quizWhy" hidden></div>
  </section>`;
}

function lessonHTML(m, l, mi, ti) {
  const nb = neighbors(mi, ti);
  const quiz = l.quiz && l.quiz.opts && l.quiz.opts.length ? quizHTML(l.quiz) : '';
  const remember = (l.remember || []).length
    ? `<section class="card remember"><span class="kicker">Remember</span><ul>${l.remember.map((r) => `<li><span class="ck">${iconSvg('check')}</span><span>${md(r)}</span></li>`).join('')}</ul></section>` : '';
  const mistake = l.mistake
    ? `<section class="card mistake"><span class="card-ico">${iconSvg('warning')}</span><div><span class="kicker">Common mistake</span><p>${md(l.mistake)}</p></div></section>` : '';
  return `<article class="lesson">
    <header class="lh">
      <div class="lh-meta"><span class="pill">Module ${m.n} <i>·</i> ${esc(m.title)}</span><span class="lh-count">Lesson ${ti + 1} of ${m.lessons.length}</span></div>
      <h1>${esc(l.title)}</h1>
    </header>
    ${l.sentence ? `<section class="onesent"><span class="os-ico">${iconSvg('bulb')}</span><div><span class="kicker">In one sentence</span><p>${md(l.sentence)}</p></div></section>` : ''}
    <div class="duo">
      ${l.analogy ? `<section class="card analogy"><span class="card-ico blue">${iconSvg('message')}</span><div><span class="kicker">Everyday analogy</span><div class="prose">${paras(l.analogy)}</div></div></section>` : ''}
      ${l.why ? `<section class="card why"><span class="kicker">Why it matters</span><p>${md(l.why)}</p></section>` : ''}
    </div>
    <section class="watch">
      <div class="sec-head"><h2>Watch it happen</h2><p>Press <b>Next</b> (or use <kbd>←</kbd> <kbd>→</kbd>) and follow the moving piece in the picture.</p></div>
      <div class="watch-grid">
        <div class="card diagram-card">
          <div class="dg-mount" id="dgMount"></div>
          <div class="dg-bar"><div class="dg-dots" id="stDots"></div><button type="button" class="replay-btn" id="stReplay">${iconSvg('replay')}<span>Replay step</span></button></div>
        </div>
        <div class="card step-card">
          <div class="step-top"><span class="step-no" id="stNo">Step 1</span><span class="step-of" id="stOf">of 1</span></div>
          <h3 id="stTitle"></h3>
          <p id="stText"></p>
          <div class="step-nav"><button type="button" class="btn ghost" id="stPrev">${iconSvg('arrowLeft')}<span>Back</span></button><button type="button" class="btn primary" id="stNext"></button></div>
        </div>
      </div>
    </section>
    <div class="duo2">${remember}${mistake}</div>
    ${quiz}
    <footer class="lesson-foot" id="lessonFoot">
      ${nb.prev ? `<button type="button" class="foot-card prev" data-go="${nb.prev.mi}:${nb.prev.ti}"><span class="fc-k">${iconSvg('arrowLeft')} Previous lesson</span><b>${esc(nb.prev.l.title)}</b></button>` : `<button type="button" class="foot-card prev" data-home><span class="fc-k">${iconSvg('home')} All modules</span><b>Back to the course home</b></button>`}
      ${nb.next ? `<button type="button" class="foot-card next" data-go="${nb.next.mi}:${nb.next.ti}"><span class="fc-k">Next lesson ${iconSvg('arrowRight')}</span><b>${esc(nb.next.l.title)}</b></button>` : `<button type="button" class="foot-card next" data-home><span class="fc-k">Finish ${iconSvg('arrowRight')}</span><b>Back to all modules</b></button>`}
    </footer>
  </article>`;
}

function openLesson(mi, ti, { step = 0, resume = false, push = true, replace = false } = {}) {
  const m = mods[mi], l = lessonAt(mi, ti);
  if (!m || !l) { goHome(false); return; }
  closePalette(); closeSidebar();
  S.view = 'lesson'; S.mi = mi; S.ti = ti; S.step = 0; S.quizPick = null;
  S.openMods.add(mi);
  document.title = `${l.title} · Bluewire`;
  const main = $('#main');
  main.innerHTML = lessonHTML(m, l, mi, ti);
  const mount = $('#dgMount');
  if (!S.diagram) S.diagram = new DiagramView(mount);
  else mount.append(S.diagram.root);
  S.diagram.setLesson(l);
  bindLesson();
  const url = `#/m/${mi + 1}/${ti + 1}`;
  try {
    if (push) history.pushState(null, '', url);
    else if (replace) history.replaceState(null, '', url);
  } catch { /* ignore */ }
  main.scrollTop = 0;
  window.scrollTo(0, 0);
  renderOutline(); updateCrumb();
  scrollOutlineToActive();
  gotoStep(clamp(step, 0, Math.max(0, l.steps.length - 1)), { instant: !!resume });
}

function bindLesson() {
  const l = () => lessonAt(S.mi, S.ti);
  const prev = $('#stPrev'), next = $('#stNext'), replay = $('#stReplay'), dots = $('#stDots');
  if (prev) prev.addEventListener('click', () => { if (S.step > 0) gotoStep(S.step - 1); });
  if (next) next.addEventListener('click', () => nextStep());
  if (replay) replay.addEventListener('click', () => S.diagram && S.diagram.replay());
  if (dots) dots.addEventListener('click', (e) => { const b = e.target.closest('[data-goto]'); if (b) gotoStep(Number(b.dataset.goto)); });
  const quiz = $('#quizCard');
  if (quiz) quiz.addEventListener('click', (e) => { const b = e.target.closest('.qopt'); if (b) answerQuiz(Number(b.dataset.q)); });
  const foot = $('#lessonFoot');
  if (foot) foot.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { const [a, b] = go.dataset.go.split(':').map(Number); openLesson(a, b); return; }
    if (e.target.closest('[data-home]')) goHome(true);
  });
  void l;
}

function nextStep() {
  const l = lessonAt(S.mi, S.ti);
  if (!l) return;
  const n = l.steps.length;
  if (S.step < n - 1) { gotoStep(S.step + 1); return; }
  const nb = neighbors(S.mi, S.ti);
  if (nb.next) openLesson(nb.next.mi, nb.next.ti);
  else goHome(true);
}

function gotoStep(i, { instant = false } = {}) {
  const l = lessonAt(S.mi, S.ti);
  if (!l) return;
  const n = l.steps.length;
  i = clamp(i, 0, n - 1);
  S.step = i;
  if (S.diagram) S.diagram.gotoStep(i, { instant });
  const st = l.steps[i] || { title: '', text: '' };
  const no = $('#stNo'), of = $('#stOf'), title = $('#stTitle'), text = $('#stText');
  if (no) no.textContent = `Step ${i + 1}`;
  if (of) of.textContent = `of ${n}`;
  if (title) title.textContent = st.title || `Step ${i + 1}`;
  if (text) text.innerHTML = md(st.text || '');
  const dots = $('#stDots');
  if (dots) dots.innerHTML = l.steps.map((_, k) => `<button type="button" class="st-dot${k === i ? ' is-on' : ''}${k < i ? ' is-past' : ''}" data-goto="${k}" aria-label="Step ${k + 1}"></button>`).join('');
  const prev = $('#stPrev'), next = $('#stNext');
  if (prev) prev.disabled = i === 0;
  const last = i === n - 1;
  const nb = neighbors(S.mi, S.ti);
  if (next) {
    const label = last ? (nb.next ? 'Next lesson' : 'All modules') : 'Next';
    next.innerHTML = `${label} ${iconSvg('arrowRight')}`;
    next.classList.toggle('is-next-lesson', last);
  }
  const card = $('.step-card');
  if (card && !instant) { card.classList.remove('step-anim'); void card.offsetWidth; card.classList.add('step-anim'); }
  if (last && !S.done.has(l.id)) {
    S.done.add(l.id);
    store.set('done', [...S.done]);
    renderOutline();
  }
  store.set('last', { mi: S.mi, ti: S.ti, step: i });
}

function answerQuiz(i) {
  const l = lessonAt(S.mi, S.ti);
  if (!l || !l.quiz || !l.quiz.opts || S.quizPick != null) return;
  S.quizPick = i;
  const q = l.quiz, ok = i === q.a;
  $$('#quizCard .qopt').forEach((b, k) => {
    b.disabled = true;
    if (k === q.a) b.classList.add('is-right');
    if (k === i && !ok) b.classList.add('is-wrong');
    if (k === i && ok) b.classList.add('is-picked');
  });
  const why = $('#quizWhy');
  if (why) {
    why.hidden = false;
    why.className = 'quiz-why ' + (ok ? 'is-ok' : 'is-no');
    const L = q.letters && q.letters.length ? q.letters : ['A', 'B', 'C', 'D'];
    const right = q.opts[q.a] != null ? ` The right answer is <b>${esc(L[q.a] || String.fromCharCode(65 + q.a))}) ${md(q.opts[q.a])}</b>.` : '';
    why.innerHTML = `<b>${ok ? 'Correct.' : 'Not quite.'}</b> ${md(q.why || '')}${ok ? '' : right}`;
  }
}

/* ---------- search palette ---------- */
function openPalette() {
  const pal = $('#palette');
  if (!pal) return;
  pal.hidden = false;
  const inp = $('#palInput');
  inp.value = '';
  S.palIdx = 0;
  renderPalette('');
  setTimeout(() => inp.focus(), 20);
}
function closePalette() { const pal = $('#palette'); if (pal) pal.hidden = true; }
function renderPalette(q) {
  const ql = String(q || '').trim().toLowerCase();
  S.palItems = flat.filter((x) => !ql || `${x.l.title} ${x.m.title} ${x.m.blurb}`.toLowerCase().includes(ql)).slice(0, 40);
  S.palIdx = clamp(S.palIdx, 0, Math.max(0, S.palItems.length - 1));
  const box = $('#palResults');
  if (!box) return;
  box.innerHTML = S.palItems.length
    ? S.palItems.map((x, i) => `<button type="button" class="pal-item${i === S.palIdx ? ' is-sel' : ''}" data-pal="${x.mi}:${x.ti}"><span class="pal-mod">M${x.m.n}</span><span class="pal-body"><b>${esc(x.l.title)}</b><i>${esc(x.m.title)}</i></span></button>`).join('')
    : `<div class="pal-empty">No lesson matches "${esc(q)}".</div>`;
}
function palMove(d) {
  if (!S.palItems.length) return;
  S.palIdx = (S.palIdx + d + S.palItems.length) % S.palItems.length;
  renderPalette($('#palInput').value);
  const sel = $('#palResults .pal-item.is-sel');
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
}

/* ---------- sidebar (mobile) ---------- */
function openSidebar() { $('#app').classList.add('side-open'); }
function closeSidebar() { $('#app').classList.remove('side-open'); }

/* ---------- routing ---------- */
function parseHash(h) {
  const m = String(h || '').match(/^#\/m\/(\d+)\/(\d+)/);
  if (!m) return null;
  const mi = clamp(parseInt(m[1], 10) - 1, 0, mods.length - 1);
  const ti = clamp(parseInt(m[2], 10) - 1, 0, 999);
  if (!lessonAt(mi, ti)) return null;
  return { mi, ti };
}
function onRoute() {
  const h = location.hash;
  if (!h || h === '#/' || h === '#') { if (S.view !== 'home') renderHome(); return; }
  const r = parseHash(h);
  if (r) { if (S.view !== 'lesson' || S.mi !== r.mi || S.ti !== r.ti) openLesson(r.mi, r.ti, { push: false }); }
}

/* ---------- global events ---------- */
function bindGlobal() {
  const app = $('#app');

  app.addEventListener('click', (e) => {
    const t = e.target;
    const modHead = t.closest('[data-mod]');
    if (modHead) {
      const mi = Number(modHead.dataset.mod);
      if (S.openMods.has(mi)) S.openMods.delete(mi); else S.openMods.add(mi);
      renderOutline();
      return;
    }
    const item = t.closest('[data-lesson]');
    if (item) { const [mi, ti] = item.dataset.lesson.split(':').map(Number); openLesson(mi, ti); return; }
    const modOpen = t.closest('[data-mod-open]');
    if (modOpen) { const [mi, ti] = modOpen.dataset.modOpen.split(':').map(Number); openLesson(mi, ti); return; }
    const go = t.closest('[data-go]');
    if (go) { const [a, b] = go.dataset.go.split(':').map(Number); openLesson(a, b); return; }
    if (t.closest('[data-continue]')) {
      const last = store.get('last', null);
      if (last && lessonAt(last.mi, last.ti)) openLesson(last.mi, last.ti, { step: last.step || 0, resume: true });
      return;
    }
    if (t.closest('[data-start]')) { if (flat[0]) openLesson(flat[0].mi, flat[0].ti); return; }
    if (t.closest('[data-home]')) { goHome(true); return; }
    if (t.closest('[data-pal-close]')) { closePalette(); return; }
    const pal = t.closest('[data-pal]');
    if (pal) { const [mi, ti] = pal.dataset.pal.split(':').map(Number); closePalette(); openLesson(mi, ti); return; }

    if (t.closest('#brandLink')) { e.preventDefault(); goHome(true); return; }
    if (t.closest('#btnHome')) { goHome(true); return; }
    if (t.closest('#btnSearch')) { openPalette(); return; }
    if (t.closest('#btnOutline')) { if ($('#app').classList.contains('side-open')) closeSidebar(); else openSidebar(); return; }
    if (t.closest('#sideBackdrop')) { closeSidebar(); return; }
  });

  const palInput = $('#palInput');
  palInput.addEventListener('input', () => { S.palIdx = 0; renderPalette(palInput.value); });
  palInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); palMove(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palMove(-1); }
    else if (e.key === 'Enter') {
      const it = S.palItems[S.palIdx];
      if (it) { closePalette(); openLesson(it.mi, it.ti); }
    } else if (e.key === 'Escape') { closePalette(); }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
    if (!$('#palette').hidden) return;
    if (e.key === 'Escape') { closeSidebar(); return; }
    const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (S.view === 'lesson') {
      if (e.key === 'ArrowRight') { e.preventDefault(); nextStep(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (S.step > 0) gotoStep(S.step - 1); }
      else if (e.key.toLowerCase() === 'r') { if (S.diagram) S.diagram.replay(); }
    }
  });

  window.addEventListener('popstate', onRoute);
  window.addEventListener('hashchange', onRoute);
}

/* ---------- boot ---------- */
function boot() {
  buildShell();
  bindGlobal();
  const hash = location.hash;
  if (!hash || hash === '#') {
    const last = store.get('last', null);
    if (last && lessonAt(last.mi, last.ti)) {
      openLesson(last.mi, last.ti, { step: last.step || 0, resume: true, push: false, replace: true });
      return;
    }
    renderHome();
    return;
  }
  if (hash === '#/') { renderHome(); return; }
  const r = parseHash(hash);
  if (r) { openLesson(r.mi, r.ti, { push: false }); return; }
  renderHome();
}

boot();

/* exposed for verification scripts */
window.__bw2 = { state: S, mods, flat, openLesson, gotoStep };
