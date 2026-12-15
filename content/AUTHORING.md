# Bluewire v2 — lesson authoring guide (read this fully before writing)

You are writing lessons for **Bluewire**, a beginner-friendly Azure course. Our readers are smart
people who have **never touched Azure** (career switchers, developers, help-desk staff). Many lessons
in the past failed because they were jargon soup: they named things without explaining them, gave no
picture in the reader's head, and never slowed down. Your job is to fix that.

**Your mission:** write lessons that a motivated beginner understands on the first read - plain words,
a concrete everyday analogy, real examples with real numbers, and a diagram that literally shows what
happens step by step.

---

## 1. The rulebook (these are graded)

1. **Explain like a patient tutor, not a textbook.** Short sentences (mostly under 20 words). Active
   voice. Use "you" and "imagine".
2. **No jargon before it is defined.** The first time a term appears, define it in the same sentence:
   "A **subnet** (a smaller slice of a network) ...". Prefer the plain word, then the technical term.
3. **Every lesson opens with "In one sentence".** One single sentence (max ~25 words) that a beginner
   could repeat to a friend. No unexplained acronyms in it.
4. **Everyday analogy.** One concrete analogy from normal life (post office, office building, hotel
   reception, library, security guard, warehouse, phone book...). Then map the parts to the real
   thing: "The VNet is the fenced plot; subnets are the numbered plots inside it...". Avoid vague
   metaphors like "it's like the cloud" - the reader is already confused about the cloud.
5. **"Why it matters"** - 1-2 sentences on what goes wrong without it, or why an Azure engineer cares.
6. **"Watch it happen" - 3 to 5 numbered steps.** Each step has a **short bold title** and 1-3 sentences
   of plain explanation. Steps must describe a VISIBLE change that the diagram can show (a box appears,
   a packet moves, a gate opens, traffic stops at a wall). This is the script for the animated diagram.
7. **"Remember"** - 2-4 short bullet facts (the exam-usable takeaway).
8. **"Common mistake"** - 1-2 sentences: the trap beginners fall into, and the right way to think.
9. **"Quick check"** - exactly one multiple-choice question with options A-D, the correct answer
   letter, and a one-sentence explanation. Wrong answers must be plausible but clearly wrong to
   someone who read the lesson.
10. **Concrete examples.** Use realistic, simple names and numbers: `10.0.1.0/24`, `web-vm`,
    `orders-db`, `https://app.contoso.com`, port `443`. Keep the same names throughout a lesson.
    Spell out acronyms on first use: "Azure Firewall Premium", "network security group (NSG)".
11. **Be accurate.** Don't invent Azure features or prices. If unsure, describe the concept simply
    and avoid specific numbers that might be wrong. No marketing fluff, no filler, no "simply".
12. **Length:** each lesson roughly 250-420 words of real explanation. Dense and clear beats long and
    padded.

---

## 2. File format (exact)

You write Markdown files named by module and part, e.g. `content/m01_1.md`, `content/m01_2.md`.
Put **at most 5 lessons per file**. Continue numbering part 2, 3... until every topic in
`content/topics/mNN.md` is covered, in the exact order given.

Start each file with a level-1 heading (optional but nice):

```markdown
# Module 1: Networking Foundations - Part 1
```

Then each lesson is a level-2 heading followed by the fixed sections:

```markdown
## Virtual Networks (VNets) and subnetting

### In one sentence
A virtual network (VNet) is your own private network inside Azure where your cloud machines talk to each other safely.

### Everyday analogy
Imagine you rent an empty plot of land and put a fence around it. That fenced plot is your VNet. Inside the fence you divide the land into numbered plots - those are subnets. Strangers outside the fence cannot walk in unless you build a gate.

### Why it matters
Without a VNet, cloud machines have no private space to call home. Every new Azure network design starts with one.

### Watch it happen
1. **You draw the fence.** You create a VNet and choose its private address range, such as `10.0.0.0/16`. That range is the land you own; it is not reachable from the internet.
2. **You split the land into plots.** You add a subnet called `web-subnet` with the range `10.0.1.0/24`. It takes a small piece of the VNet's range.
3. **You place a server inside.** A virtual machine `web-vm` gets the address `10.0.1.4` from that subnet and can talk to other machines in the VNet directly.

### Remember
- A VNet is a private network in Azure with an address range you choose.
- Subnets are smaller ranges inside a VNet that group related machines.
- By default, machines in the same VNet can reach each other; the internet cannot reach in.
- Two VNets with overlapping ranges cause trouble later - plan ranges carefully.

### Common mistake
Beginners think a VNet is a physical network they have to buy. It is just a logical boundary in Azure - you create one in seconds and pay nothing for the VNet itself.

### Quick check
**Question:** A VNet uses the range `10.0.0.0/16`. Which of these can be a valid subnet inside it?
- A) `10.0.0.0/16`
- B) `10.0.5.0/24`
- C) `192.168.5.0/24`
- D) `172.16.5.0/24`
**Answer:** B
**Why:** `10.0.5.0/24` sits inside `10.0.0.0/16`. Option A is the whole VNet's range, and C and D belong to different private ranges.

### Diagram
```json
{
  "nodes": [
    { "id": "internet", "label": "Internet", "kind": "internet", "col": 0, "row": 0 },
    { "id": "vnet", "label": "VNet 10.0.0.0/16", "kind": "vnet", "col": 1, "row": 1 },
    { "id": "web", "label": "web-subnet 10.0.1.0/24", "kind": "subnet", "col": 2, "row": 0 },
    { "id": "webvm", "label": "web-vm 10.0.1.4", "kind": "vm", "col": 3, "row": 0 },
    { "id": "db", "label": "db-subnet 10.0.2.0/24", "kind": "subnet", "col": 2, "row": 2 },
    { "id": "dbvm", "label": "orders-db 10.0.2.5", "kind": "database", "col": 3, "row": 2 }
  ],
  "links": [
    ["internet", "vnet"],
    ["vnet", "web"],
    ["web", "webvm"],
    ["vnet", "db"],
    ["db", "dbvm"]
  ],
  "beats": [
    { "focus": ["vnet"], "packet": { "from": "internet", "to": "vnet", "label": "blocked" } },
    { "focus": ["web", "webvm"], "packet": { "from": "vnet", "to": "web", "label": "10.0.1.0/24" } },
    { "focus": ["webvm", "dbvm"], "packet": { "from": "webvm", "to": "dbvm", "label": "SQL 1433" } }
  ]
}
```
```

The `beats` array must have **one entry per "Watch it happen" step, in the same order**.
Each beat may contain:
- `"focus": ["nodeId", ...]` - the nodes to spotlight for this step (1-3 ids). Other nodes fade.
- `"packet": { "from": "nodeId", "to": "nodeId", "label": "short text" }` - optional moving packet
  that travels along the link from `from` to `to` (keep the label under 26 characters).
- `{}` - a valid empty beat if a step needs no visual change.

---

## 3. Diagram rules (the JSON block)

- Valid JSON only: **double quotes**, no comments, no trailing commas. Keep the whole block small.
- **Nodes:** 4-7 nodes is ideal (never more than 8). Each node:
  `{ "id": "lowercase_id", "label": "Short label, max 32 chars", "kind": "one_of_the_kinds_below", "col": 0-3, "row": 0-2 }`
  Optional `"sub": "tiny note, max 24 chars"`.
- **Grid:** `col` goes left (0) to right (3). `row` goes top (0) to bottom (2). Every node must sit on
  a distinct (col, row) pair. Spread nodes out; avoid piling everything in one column.
- **Links:** `[["fromId", "toId"], ...]` - 2 to 8 links, only between nodes that exist. A link means
  "these two things talk directly or belong together" (plain line, no arrows).
- **Beats:** as described above. Every id in `focus` or `packet` must exist in `nodes`.
- **Allowed kinds** (use exactly these spellings; pick the closest one):
  `user, team, internet, cloud, laptop, phone, server, vm, container, pod, database, storage, disk,
  vnet, subnet, router, switch, firewall, gateway, vpn, dns, loadbalancer, identity, key, vault,
  certificate, monitor, log, pipeline, repo, region, building, lock, shield, clock, gear, document,
  queue, event, function, api, service, cluster, policy, check, backup, money, globe, mail, file,
  message, code, terminal, target, warning, bulb, peering, privateendpoint, resolver, nat, route,
  hub, spoke, nsg, waf, frontdoor, scale, dnszone, expressroute, sql, cosmos, devops, terraform,
  bicep, kubernetes, servicebus, eventhub, eventgrid, apim, sentinel, defender, arc, lighthouse,
  policy, cost`
- Node labels and packet labels are shown as-is: keep them short and readable (no newlines).

---

## 4. Working method

1. Read this guide and `content/topics/mNN.md` (your module's topic list) first.
2. Write **one `write` call per file**, 4-5 lessons max per file.
   - Part 1: `content/mNN_1.md`
   - Part 2: `content/mNN_2.md`
   - ... until every topic is covered.
3. Keep the exact topic titles from `content/topics/mNN.md` as the `##` lesson headings (you may add
   a short plain-language expansion in parentheses if the title is pure jargon, e.g.
   `## Azure Policy (guardrails for your cloud)`; otherwise keep it identical).
4. Do not write anything outside `content/mNN_*.md` for your module. Do not edit other modules,
   the app, or the guide. Do not run builds or tests.
5. Before finishing, re-read your files quickly and confirm: every lesson has all sections, JSON
   parses (check quotes/commas), beats count equals steps count, and every topic from the topic list
   has a lesson. Then reply with only a one-line summary: module number, number of lessons, file names.
