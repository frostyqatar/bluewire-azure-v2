# Bluewire v2 — Azure, explained simply

**Live site:** https://frostyqatar.github.io/bluewire-azure-v2/
**Repo:** https://github.com/frostyqatar/bluewire-azure-v2

A from-scratch rewrite of the Azure lessons with one goal: **actually explain Azure to a beginner.**
20 modules · 234 lessons. Every lesson opens with one plain sentence, an everyday analogy, and a picture
that plays out step by step.

---

## What a lesson looks like

| Part | What it does |
|---|---|
| **In one sentence** | The whole idea in one plain sentence, no unexplained jargon |
| **Everyday analogy** | A real-life picture (fenced land, post office, hotel key card…) mapped to the real thing |
| **Why it matters** | What breaks without it / why an Azure engineer cares |
| **Watch it happen** | 3–5 numbered steps, each with a short title and 1–3 plain sentences. The diagram beside it spotlights the nodes for that step and animates the "packet" along the link |
| **Remember** | 2–4 short takeaway bullets |
| **Common mistake** | The trap beginners fall into and how to think instead |
| **Quick check** | One multiple-choice question with instant feedback and an explanation |
| **Diagram model** | Per lesson, 4–7 nodes on a small grid + links + one beat per step (`focus` nodes, optional `packet {from, to, label}`) |

The diagram is generated from each lesson's JSON model — no screenshots or hand-drawn art. Node
**kinds** (78 in use) map to icons, colours and categories (`vnet`, `subnet`, `router`, `firewall`,
`gateway`, `vpn`, `dns`, `loadbalancer`, `privateendpoint`, `pod`, `sql`, `eventhub`, `monitor`…), so the
same tiny schema covers networking, identity, data, messaging, DevOps, governance and troubleshooting.

## The student app

- **Warm "paper textbook" theme** — cream paper, ink serif headings (Fraunces), Inter body, JetBrains
  Mono for addresses/commands. No dark neon dashboard, no 3D gimmicks.
- **Home** — hero, "continue / start", progress, 20 module cards with completion bars.
- **Sidebar outline** — collapsible modules, lesson list with done ticks, active highlight; off-canvas
  drawer on phones.
- **Interactive diagram** — 760×450 logical stage scaled to fit; curved links; focus/dim states; animated
  packet dot with label; step dots; Replay; keyboard ← → and R.
- **Step card** — current step title, text, Back / Next; on the last step Next becomes "Next lesson".
- **Quick check** — click an answer to see right/wrong colouring and the explanation.
- **Search** (Ctrl K) — filters all 234 lessons by title/module/blurb, arrows + Enter.
- **Progress & resume** — learned lessons and your last lesson+step are saved in `localStorage`
  (`bw2:done`, `bw2:last`); the bare root link resumes where you left off. Deep links: `#/m/<module>/<lesson>`.
- Responsive down to phone widths.

## How the content was made (agent pipeline)

1. `content/AUTHORING.md` defined the lesson format, the "explain like a patient tutor" rulebook and the
   diagram JSON schema, plus a full worked example.
2. `content/topics/mNN.md` listed the 234 topics (kept from the original curriculum outline) and
   `content/modules.json` holds plain-language module titles/blurbs.
3. **20 independent free-model agents** wrote modules in parallel (66 markdown files):
   - **Muse Ember 1.1 Free** (`opencode-go/muse-ember-1.1-free`): modules 1, 3, 5, 7, 9, 11, 12, 13, 17, 19, 20 (10, 9, 10, 11, 11, 11, 15, 13, 13, 14, 17 = 134 lessons)
   - **SubQ Savant 1.4 Free** (`opencode-go/subq-savant-1.4-free`): modules 2, 4, 6, 8, 10, 14, 15, 16, 18 (9, 10, 10, 12, 10, 12, 12, 13, 12 = 100 lessons)
   - Each agent read the authoring guide + its topic list, wrote `content/mNN_1.md`… in batches of ≤4 lessons, and was told to self-check JSON validity, beat/step counts and required sections.
4. `tools/build-content.mjs` parses the markdown into `src/data/course.json`:
   forgiving section/quiz/list parsing, JSON repair (smart quotes, trailing commas), id normalisation,
   auto-layout de-duplication of grid cells, beat padding/validation, and a missing-section report.
5. Visualisation decision: a fresh **2D textbook diagram** rather than 3D — clarity over spectacle. The
   lesson text and the diagram model stay separate, so the picture can only show what the words say.

## Verified counts

- **234/234 lessons parsed** across all 20 modules; content audit: **0 issues**
  (every lesson has sentence, analogy, why, 3–5 steps, ≥2 remember bullets, mistake, a 4-option quiz with
  answer + explanation, a 4–7 node diagram with links and a beat per step).
- Browser audit (`node tools/audit.mjs`, Playwright): **234 lessons, 0 failed, 0 JS errors** — opens every
  lesson, checks title/sections/node count/quiz count, walks every step via the Next button, verifies the
  lesson is marked done, answers the quiz and checks the explanation appears.
- Screenshots (desktop + mobile): `shots/` (`final-home.png`, `final-lesson-top.png`, `final-watch.png`,
  `final-watch7.png`, `final-quiz.png`, `final-search.png`, `mobile-*.png`).

## Run / build / deploy

```powershell
cd D:\Development\azure_lessons_v2
npm install
npm run content          # parse content/mNN_*.md -> src/data/course.json
npm run dev              # or: npm run build && npm run preview   (http://localhost:4220/)
npm run audit            # Playwright audit of all 234 lessons (needs preview running)
npm run deploy           # build + push dist/ to the gh-pages branch
```

## Files

```
content/
  AUTHORING.md          authoring guide + worked example given to the lesson writers
  modules.json          module titles / plain-language blurbs
  topics/mNN.md         topic lists per module
  mNN_1.md …            lesson source (Markdown + diagram JSON), 66 files, 234 lessons
tools/
  build-content.mjs     markdown -> src/data/course.json (parser, validator, report)
  audit.mjs             Playwright browser audit of every lesson
src/
  main.js               app: shell, outline, home, lesson page, step player, quiz, search, routing, storage
  diagram.js            DiagramView: grid layout, curved links, focus/dim, animated packet
  icons.js              inline SVG icon set + 78-kind -> { icon, group } mapping
  styles.css            paper-textbook design system + responsive layout
  data/course.json      generated lesson data
index.html · vite.config.js · package.json
```

## Honest notes

- All lesson prose was written by free models from a strict authoring guide, then machine-checked for
  structure and spot-read. The explanations are clear and consistent, but facts should still be reviewed
  by a human before using this for paid exam prep; Azure changes and small inaccuracies are possible.
- Each lesson takes about five minutes; 234 lessons is a full curriculum.
- The old GitHub Pages repo (`bluewire-azure-lessons`) is untouched and still hosts the reverted v1 site.
