/*
 * audit.mjs — opens every lesson in a real browser and checks it teaches + works.
 *   node tools/audit.mjs
 *   BASE=http://localhost:4220/ node tools/audit.mjs
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('D:/Development/adhd/node_modules/playwright')); }

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE || 'http://localhost:4220/';
const course = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'course.json'), 'utf8'));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

let bad = 0, total = 0;
const t0 = Date.now();
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__bw2, null, { timeout: 30000 });

for (const m of course.modules) {
  for (let ti = 0; ti < m.lessons.length; ti++) {
    const l = m.lessons[ti];
    total++;
    const before = errors.length;
    await page.goto(`${BASE}#/m/${m.n}/${ti + 1}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__bw2 && window.__bw2.state.view === 'lesson', null, { timeout: 15000 });
    await page.waitForTimeout(120);
    const info = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const st = window.__bw2.state;
      return {
        h1: q('.lh h1')?.innerText || '',
        sentence: q('.onesent p')?.innerText || '',
        nodes: document.querySelectorAll('.dg-node').length,
        dims: document.querySelectorAll('.dg-node.is-dim').length,
        stepTitle: q('#stTitle')?.innerText || '',
        stepText: (q('#stText')?.innerText || '').length,
        quiz: document.querySelectorAll('#quizCard .qopt').length,
        hasAnalogy: !!(q('.analogy')?.innerText || '').trim(),
        hasWhy: !!(q('.why')?.innerText || '').trim(),
        remember: document.querySelectorAll('.remember li').length,
        hasMistake: !!(q('.mistake')?.innerText || '').trim(),
        step: st.step,
      };
    });
    const problems = [];
    if (info.h1 !== l.title) problems.push(`title "${info.h1}" != "${l.title}"`);
    if (!info.sentence) problems.push('no one-sentence');
    if (!info.hasAnalogy) problems.push('no analogy');
    if (!info.hasWhy) problems.push('no why');
    if (!info.remember) problems.push('no remember');
    if (!info.hasMistake) problems.push('no mistake');
    if (!info.stepTitle || !info.stepText) problems.push('no step text');
    if (info.nodes !== l.diagram.nodes.length) problems.push(`nodes ${info.nodes} != ${l.diagram.nodes.length}`);
    if (info.quiz !== l.quiz.opts.length) problems.push(`quiz opts ${info.quiz} != ${l.quiz.opts.length}`);
    // walk all steps with the Next button; verify last step marks the lesson done
    for (let s = 1; s < l.steps.length; s++) {
      await page.click('#stNext');
      await page.waitForTimeout(60);
    }
    const after = await page.evaluate(() => ({ step: window.__bw2.state.step, done: window.__bw2.state.done.has(window.__bw2.flat.find((f) => f.mi === window.__bw2.state.mi && f.ti === window.__bw2.state.ti).l.id), title: document.querySelector('#stTitle')?.innerText || '' }));
    if (after.step !== l.steps.length - 1) problems.push(`step stuck at ${after.step}`);
    if (!after.done) problems.push('not marked done at last step');
    // answer the quiz (pick the right option) and verify the explanation shows
    if (info.quiz) {
      const okBtn = await page.$(`#quizCard .qopt[data-q="${l.quiz.a}"]`);
      if (okBtn) { await okBtn.click(); await page.waitForTimeout(50); }
      const why = await page.evaluate(() => { const el = document.querySelector('#quizWhy'); return el && !el.hidden ? el.innerText.length : 0; });
      if (!why) problems.push('quiz why did not show');
    }
    if (errors.length > before) problems.push('JS error: ' + errors[errors.length - 1]);
    if (problems.length) {
      bad++;
      if (bad <= 25) console.log(`FAIL m${m.n}/${ti + 1} ${l.title} :: ${problems.join(' | ')}`);
    }
  }
  console.log(`m${String(m.n).padStart(2, '0')} ${m.lessons.length} lessons checked (running total ${total})`);
}
console.log(`\nAudited ${total} lessons in ${((Date.now() - t0) / 1000).toFixed(1)}s · failed: ${bad} · js errors: ${errors.length}`);
errors.slice(0, 8).forEach((e) => console.log('  ', e));
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
