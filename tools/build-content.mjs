/*
 * build-content.mjs — parses content/mNN_*.md into src/data/course.json.
 *
 * Each lesson:  ## Title  +  ### sections  (In one sentence, Everyday analogy, Why it matters,
 * Watch it happen, Remember, Common mistake, Quick check, Diagram{json}).
 * Forgiving about formatting, strict about reporting what is missing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'src', 'data', 'course.json');

const SECTION_ALIASES = new Map(Object.entries({
  'in one sentence': 'sentence', 'one sentence': 'sentence', 'in a sentence': 'sentence', 'the one sentence': 'sentence', 'simple sentence': 'sentence',
  'everyday analogy': 'analogy', 'analogy': 'analogy', 'real life analogy': 'analogy', 'everyday example': 'analogy',
  'why it matters': 'why', 'why this matters': 'why', 'why you care': 'why',
  'watch it happen': 'steps', 'how it works': 'steps', 'watch it work': 'steps', 'step by step': 'steps', 'what happens': 'steps', 'watch it happen step by step': 'steps',
  'remember': 'remember', 'remember this': 'remember', 'key takeaways': 'remember', 'key points': 'remember', 'to remember': 'remember',
  'common mistake': 'mistake', 'common mistakes': 'mistake', 'common pitfalls': 'mistake', 'watch out': 'mistake', 'common trap': 'mistake',
  'quick check': 'quiz', 'quiz': 'quiz', 'check yourself': 'quiz', 'quick quiz': 'quiz', 'test yourself': 'quiz', 'quick question': 'quiz',
  'diagram': 'diagram', 'diagram model': 'diagram', 'visual model': 'diagram',
}));

const keyOf = (s) => String(s).toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
const clean = (s) => String(s || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
const stripNum = (s) => String(s || '').replace(/^\s*\d+\s*[.)]\s*/, '').trim();
const normId = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');

function parseSections(block) {
  const sections = {};
  let cur = null;
  let buf = [];
  const flush = () => { if (cur) sections[cur] = (sections[cur] ? sections[cur] + '\n' : '') + buf.join('\n').trim(); buf = []; };
  for (const raw of block.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    let m = line.match(/^\s{0,3}#{3,4}\s+(.+?)\s*#*\s*$/);
    if (m) {
      const k = SECTION_ALIASES.get(keyOf(m[1]));
      if (k) { flush(); cur = k; continue; }
    }
    // bold-label style: **In one sentence:** text   or  **In one sentence**: text
    m = line.match(/^\s*\*\*([^*]{2,48}?)\s*:?\s*\*\*\s*:?\s*(.*)$/);
    if (m) {
      const k = SECTION_ALIASES.get(keyOf(m[1]));
      if (k) { flush(); cur = k; if (m[2].trim()) buf.push(m[2].trim()); continue; }
    }
    if (cur) buf.push(line);
  }
  flush();
  return sections;
}

function parseSteps(text) {
  const lines = String(text || '').split(/\r?\n/);
  let items = [];
  let cur = null;
  const flush = () => { if (cur != null) items.push(cur.trim()); cur = null; };
  for (const ln of lines) {
    const num = ln.match(/^\s*(\d+)[.)]\s+(.*)$/);
    const bul = ln.match(/^\s*[-*•]\s+(.*)$/);
    if (num) { flush(); cur = num[2]; }
    else if (bul && cur == null) { items.push(bul[1].trim()); }
    else if (cur != null && ln.trim()) cur += ' ' + ln.trim();
  }
  flush();
  if (!items.length) {
    // fall back: paragraphs
    items = String(text || '').split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p.length > 12);
  }
  return items.map((raw, i) => {
    const m = raw.match(/^\*\*(.+?)\*\*\s*[.:\-–—]?\s*(.*)$/);
    if (m) return { title: clean(m[1]).replace(/[.:]+$/, ''), text: clean(m[2]) };
    const m2 = raw.match(/^([A-Z][^.!?]{2,48}?)[.:\-–—]\s+(.*)$/);
    if (m2 && m2[1].split(' ').length <= 8) return { title: clean(m2[1]), text: clean(m2[2]) };
    return { title: `Step ${i + 1}`, text: clean(raw) };
  });
}

function parseList(text) {
  const items = [];
  let cur = null;
  for (const ln of String(text || '').split(/\r?\n/)) {
    const m = ln.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (m) { if (cur != null) items.push(cur.trim()); cur = m[1]; }
    else if (cur != null && ln.trim()) cur += ' ' + ln.trim();
  }
  if (cur != null) items.push(cur.trim());
  return items.map(clean).filter(Boolean);
}

function parseQuiz(text) {
  const lines = String(text || '').split(/\r?\n/);
  let q = '', opts = [], answer = null, why = '', mode = 'q', optBuf = null;
  let qLines = [], whyLines = [];
  const flushOpt = () => { if (optBuf) { opts.push({ letter: optBuf.letter, text: clean(optBuf.lines.join(' ')) }); optBuf = null; } };
  for (const raw of lines) {
    const ln = raw.trim();
    if (!ln) continue;
    let m;
    if ((m = ln.match(/^(?:\*\*)?Question(?:\*\*)?\s*:?\s*(.*)$/i))) { mode = 'q'; if (m[1]) qLines.push(clean(m[1]).replace(/^\*\*|\*\*$/g, '')); continue; }
    if ((m = ln.match(/^(?:\*\*)?Why(?:\*\*)?\s*:?\s*(.*)$/i))) { flushOpt(); mode = 'why'; if (m[1]) whyLines.push(m[1]); continue; }
    if ((m = ln.match(/^(?:\*\*)?(?:Answer|Correct answer|Correct|Ans)(?:\*\*)?\s*:?\s*(.*)$/i))) {
      flushOpt();
      mode = 'answer';
      let rest = clean(m[1]).replace(/^\*\*/, '');
      const am = rest.match(/^\**\s*([A-Da-d])\b\**\s*[).:\-–—]?\s*(.*)$/);
      if (am) { answer = am[1].toUpperCase(); rest = clean(am[2]).replace(/^[\-–—:.]\s*/, '').replace(/^\*\*/, ''); if (rest) whyLines.push(rest); }
      continue;
    }
    // option line:  - A) text   |  **A.** text  |  A) text  | - **B)** text
    if (mode !== 'why' && mode !== 'answer') {
      const om = ln.match(/^(?:[-*]\s*)?(?:\*\*)?\(?([A-D])\)?[).:]\s*(?:\*\*)?\s*(.*)$/);
      if (om && (mode === 'q' || mode === 'opt')) {
        flushOpt();
        mode = 'opt';
        optBuf = { letter: om[1].toUpperCase(), lines: [clean(om[2]).replace(/^\*\*/, '')] };
        continue;
      }
    }
    if (mode === 'opt' && optBuf) optBuf.lines.push(ln.replace(/^\*\*|\*\*$/g, ''));
    else if (mode === 'why' || mode === 'answer') whyLines.push(ln);
    else qLines.push(ln);
  }
  flushOpt();
  q = clean(qLines.join(' ')).replace(/^\*\*|\*\*$/g, '');
  why = clean(whyLines.join(' ')).replace(/^\*\*|\*\*$/g, '');
  return { q, opts, answer, why };
}

function repairJson(src) {
  let s = String(src || '').trim().replace(/^\uFEFF/, '');
  s = s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  s = s.replace(/,\s*([}\]])/g, '$1');
  return s;
}

function parseDiagram(block) {
  const fences = [...block.matchAll(/```(?:json|JSON)?\s*([\s\S]*?)```/g)].map((m) => m[1]);
  const cand = fences.find((f) => /"nodes"\s*:/.test(f)) || fences.find((f) => /"nodes"\s*:/.test(f.replace(/[“”]/g, '"')));
  if (!cand) return { diagram: null, error: 'no json fence with "nodes"' };
  let raw;
  try { raw = JSON.parse(repairJson(cand)); }
  catch (e) { return { diagram: null, error: 'JSON parse: ' + e.message }; }
  return { diagram: normalizeDiagram(raw), error: null };
}

function normalizeDiagram(raw) {
  if (!raw || !Array.isArray(raw.nodes)) return null;
  const nodes = [];
  const seen = new Set();
  const taken = new Set();
  for (const n of raw.nodes) {
    if (!n || typeof n !== 'object') continue;
    const id = normId(n.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    let col = Number.isFinite(Number(n.col)) ? Math.max(0, Math.min(4, Math.round(Number(n.col)))) : 0;
    let row = Number.isFinite(Number(n.row)) ? Math.max(0, Math.min(4, Math.round(Number(n.row)))) : 0;
    // move duplicates to the next free cell so cards never sit on top of each other
    let guard = 0;
    while (taken.has(`${col},${row}`) && guard < 60) {
      guard++;
      col++;
      if (col > 4) { col = 0; row = (row + 1) % 5; }
    }
    taken.add(`${col},${row}`);
    nodes.push({
      id,
      label: clean(n.label || n.name || id).slice(0, 46),
      sub: clean(n.sub || '').slice(0, 34),
      kind: String(n.kind || 'service').toLowerCase().trim().replace(/[^a-z0-9_]/g, '') || 'service',
      col, row,
    });
    if (nodes.length >= 10) break;
  }
  const idSet = new Set(nodes.map((n) => n.id));
  const links = [];
  const linkSet = new Set();
  for (const l of Array.isArray(raw.links) ? raw.links : []) {
    let a, b;
    if (Array.isArray(l)) { a = l[0]; b = l[1]; }
    else if (l && typeof l === 'object') { a = l.from ?? l.a ?? l.source; b = l.to ?? l.b ?? l.target; }
    if (!a || !b) continue;
    a = normId(a); b = normId(b);
    if (!idSet.has(a) || !idSet.has(b) || a === b) continue;
    const key = [a, b].sort().join('|');
    if (linkSet.has(key)) continue;
    linkSet.add(key);
    links.push([a, b]);
  }
  const rawBeats = Array.isArray(raw.beats) ? raw.beats : [];
  const beats = rawBeats.map((b) => {
    const out = {};
    if (b && typeof b === 'object') {
      const foc = Array.isArray(b.focus) ? b.focus : b.focus ? [b.focus] : [];
      const f = foc.map((x) => normId(x)).filter((x) => idSet.has(x));
      if (f.length) out.focus = [...new Set(f)];
      if (b.packet && typeof b.packet === 'object') {
        const from = normId(b.packet.from);
        const to = normId(b.packet.to);
        if (idSet.has(from) && idSet.has(to) && from !== to) {
          out.packet = { from, to, label: clean(b.packet.label || '').slice(0, 30) };
        }
      }
    }
    return out;
  });
  return { nodes, links, beats };
}

function cleanTitle(h) {
  return clean(stripNum(h)).replace(/^lesson\s*\d+\s*[:.\-–—]\s*/i, '').replace(/^\*\*|\*\*$/g, '');
}

function parseLesson(rawBlock, heading) {
  const sections = parseSections(rawBlock);
  const missing = [];
  const sentence = clean((sections.sentence || '').replace(/\s+/g, ' '));
  if (!sentence) missing.push('sentence');
  const analogy = clean((sections.analogy || '').replace(/\n{2,}/g, '\n\n'));
  if (!analogy) missing.push('analogy');
  const why = clean((sections.why || '').replace(/\s+/g, ' '));
  if (!why) missing.push('why');
  let steps = parseSteps(sections.steps);
  if (!steps.length) { missing.push('steps'); steps = [{ title: 'Look at the picture', text: 'The diagram shows the main pieces and how they connect.' }]; }
  let remember = parseList(sections.remember);
  if (!remember.length) missing.push('remember');
  const mistake = clean((sections.mistake || '').replace(/\s+/g, ' '));
  if (!mistake) missing.push('mistake');
  const quizRaw = parseQuiz(sections.quiz);
  if (!quizRaw.q || quizRaw.opts.length < 2) missing.push('quiz');
  const letters = quizRaw.opts.map((o) => o.letter);
  let ai = quizRaw.answer ? letters.indexOf(quizRaw.answer) : -1;
  if (ai < 0) ai = 0;
  const quiz = { q: quizRaw.q, opts: quizRaw.opts.map((o) => o.text), letters, a: ai, why: quizRaw.why };
  const { diagram, error } = parseDiagram(rawBlock);
  let dg = diagram;
  if (!dg || !dg.nodes.length) {
    missing.push('diagram');
    if (error) missing.push('diagram:' + error.slice(0, 50));
    // tiny fallback so the app still renders: title + key steps as a chain
    const chain = ['lesson', ...steps.slice(0, 4).map((_, i) => `s${i + 1}`)].slice(0, 5);
    dg = {
      nodes: chain.map((id, i) => ({ id, label: i === 0 ? cleanTitle(heading).slice(0, 30) : `Step ${i}`, sub: '', kind: i === 0 ? 'bulb' : 'service', col: i, row: 0 })),
      links: chain.slice(1).map((id, i) => [chain[i], id]),
      beats: steps.map(() => ({})),
    };
  }
  const beats = steps.map((_, i) => dg.beats[i] || {});
  dg = { ...dg, beats };
  return {
    title: cleanTitle(heading),
    sentence, analogy, why, steps, remember, mistake, quiz,
    diagram: dg, missing,
  };
}

/* ---------- run ---------- */
const meta = JSON.parse(fs.readFileSync(path.join(CONTENT, 'modules.json'), 'utf8'));
const report = { missing: {}, totalMissing: 0, expected: 0, parsed: 0 };
const modulesOut = [];

for (const m of meta) {
  const nn = String(m.n).padStart(2, '0');
  const files = fs.readdirSync(CONTENT)
    .filter((f) => new RegExp(`^m${nn}(?:_\\d+)?\\.md$`, 'i').test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const lessons = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(CONTENT, f), 'utf8').replace(/^\uFEFF/, '');
    // split on level-2 headings
    const parts = text.split(/\r?\n(?=##\s+)/);
    for (const part of parts) {
      const hm = part.match(/^##\s+(.+?)\s*$/m);
      if (!hm) continue;
      // ignore '###' (they don't match '## ' because of the third # requirement: regex requires '##' then whitespace)
      const block = part.slice(hm.index + hm[0].length);
      const lesson = parseLesson(block, hm[1]);
      if (!lesson.title) continue;
      lessons.push({ ...lesson, _src: f });
    }
  }
  lessons.forEach((l, ti) => {
    delete l._src;
    l.id = `${m.id}-${ti + 1}`;
    l.mi = m.n - 1; l.ti = ti;
    if (l.missing.length) {
      report.missing[`m${nn} #${ti + 1} ${l.title}`] = l.missing;
      report.totalMissing += l.missing.length;
    }
  });
  report.expected += m.topics; report.parsed += lessons.length;
  modulesOut.push({ n: m.n, id: m.id, title: m.title, blurb: m.blurb, topics: m.topics, lessons });
}

const course = {
  generatedAt: new Date().toISOString(),
  stats: { modules: modulesOut.length, lessons: modulesOut.reduce((a, m) => a + m.lessons.length, 0), expected: report.expected },
  modules: modulesOut,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(course, null, 1));
console.log(`parsed ${report.parsed}/${report.expected} lessons from ${modulesOut.filter((m) => m.lessons.length).length}/${meta.length} modules -> ${path.relative(ROOT, OUT)}`);
for (const m of modulesOut) {
  console.log(`  m${String(m.n).padStart(2, '0')} ${String(m.lessons.length).padStart(2, '0')}/${m.topics}  ${m.lessons.length < m.topics ? 'MISSING ' + (m.topics - m.lessons.length) : 'ok'}`);
}
if (report.totalMissing) {
  console.log(`warnings (${report.totalMissing}):`);
  for (const [k, v] of Object.entries(report.missing)) console.log('  -', k, '::', v.join(', '));
}
