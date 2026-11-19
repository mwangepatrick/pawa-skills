---
name: pawa-explain
description: >-
  Use when explaining why something broke: a bug, a failing test or CI run, an issue report, an
  incident, or when the user asks to "explain", "show why" or "picture" a failure. Draws the
  root cause on one private artifact page (what the thing does, causes ruled out, the state change
  that breaks it, the conditions behind it, fix options). Planning the fix is pawa-plan.
---

# Pawa explain

The user understands a failure fastest from pictures of the real system. You write a small JSON
file; `scripts/pawa-explain.mjs` renders the page. **Never hand-write the HTML and never read the generated
file.** The renderer already handles layout, themes and phone widths.

## 1. Establish the facts first

The page explains a cause you have proved, so the diagnosis comes before the drawing.

- Reproduce the failure. A cause counts as `confirmed` only when a run flips on it (a planted row,
  a reverted line, an isolated run). Everything else is `open`.
- Note each command and its result as you go; they become the `evidence` view.
- Label every claim you read from code without running it: "from code, not run".

Done when you can name the cause and the run that confirmed it. For PawaPos failures, start with [`pawapos-debugging`](../pawapos-debugging/) for log memory and build provenance, and use [`pawa-monitor`](../pawa-monitor/) when remote evidence is needed.

## 2. Pick the views

Each view answers one question. Use the ones the failure needs, in this order:

| Question | View (`type`) | Use when |
|---|---|---|
| What does the failing thing do, and what did it get? | `anatomy` | Always, for tests and features |
| Which causes were checked? | `causes` | The report blames something that turned out innocent |
| What changes, step by step, to produce the bad state? | `states` | Always: this is the core of the page |
| What must all be true for it to fail? | `conditions` | The failure is intermittent or needs several things at once |
| Which paths or variants are affected, now and after each fix? | `matrix` | More than one code path, version or caller |
| Why didn't anything catch it? | `callout` | A comment, doc or assumption was wrong |
| What are the fixes? | `fixes` | Always |
| What was run? | `evidence` | Always, last |

Every view shows real objects from this system: rows, requests, hooks, files, test steps. Metaphor
models (iceberg, Swiss cheese, 5 Whys) were tried on #1062 and dropped because they restated the
timeline. View titles are plain questions or statements about this bug; the renderer adds the
numbers.

## 3. Write the JSON

Path: `~/.claude-work/pawa-explains/<slug>.json`, slug = issue number + 2-3 words
(`1062-speaker-chip`). If the file exists, edit it.

Top level: `title` (2-4 word name), `eyebrow` (`Issue #N · context`), `heading`, `summary`
(1-2 sentences), `verdict[]` (≤ 3 `{label, value, note?}`: what failed, the reported suspect,
the real cause), `next` (the single next action), `views[]`, `artifact` (URL, set after the first
publish). Every view takes `title`, optional `intro` (one line above) and `note` (one line below).

- **anatomy**: `steps[]` of `{title, text}` (≤ 4), `expected` and `actual` as `{label, items[], note?}`.
  An item is a string or `{text, kind}`, with `kind: "extra"` for the unexpected thing and `"free"` for the untouched one.
- **causes**: `question`, `branches[]` of `{text, verdict: "ruled-out"|"confirmed"|"open", why}`.
  `why` names the run that decided it.
- **states**: `frames[]` in time order, each `{who, title, hot?, tables[], counter?, text?}`.
  `hot: true` marks the frames where it goes wrong. A table is `{name, rows[]}`; a row is
  `["a", "b"]` or `{cells, state: "new"|"gone"|"stale"|"meta"}`. `counter` is `{label, value, reset?}`
  for IDs, versions or retries. Follow one concrete ID or request through every frame.
- **conditions**: `result`, `gate` (`"and"` default, or `"or"`), `conditions[]` of
  `{title, text, source, cuts[] of {fix, text}, open?}`, `insight`.
  `open` says why a condition stays (not proposed, can't fix).
- **matrix**: `rowHeader`, `columns[]`, `rows[]` of `{label, sub?, highlight?, cells[]}`; a cell is
  `{text, tone: "good"|"bad"|"muted"}`. Highlight the rows this failure went through.
- **callout**, **evidence**: `items[]`.
- **fixes**: `options[]` of `{name, change, time, fixes, recommended?}` with a concrete time.

Text supports `` `code` ``, `**bold**` and `*italic*`. Plain words, no em-dashes. Sample:
`examples/1062-speaker-chip.json` (a WordPress sample, format only) uses every view; read it when the schema leaves you unsure.

## 4. Render and publish

```bash
node <skill-dir>/scripts/pawa-explain.mjs ~/.claude-work/pawa-explains/<slug>.json -o <scratchpad>/<slug>.html
```

`<skill-dir>` is this skill's folder: `~/.claude/skills/pawa-explain` in Claude, `~/.codex/skills/pawa-explain` in Codex. It prints the HTML path, or a list of errors to fix in the JSON. Then publish:

- **First time:** publish the HTML with `icon: "bug"` and a one-sentence `description`. Save the
  returned URL into the JSON as `"artifact"`.
- **Same session:** republish the same `file_path` to keep the URL.
- **Later session:** read the artifact first (`action: "read"`), then publish with `url` set to `artifact`.

## 5. Reply

Give the link, the cause in one sentence, what is confirmed versus inferred, and the decision
waiting on the user. Don't restate the diagrams.
