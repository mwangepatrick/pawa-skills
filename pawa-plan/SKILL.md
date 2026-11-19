---
name: pawa-plan
description: >-
  Use when planning a task, picking up an issue or branch, scoping a fix, or when the user asks to
  "plan", "draw", "map", "visualize" or "picture" work. Draws the plan as high-level diagrams
  (issue tree, before/after flow, dependency map, abstraction ladder, pre-mortem) on one private
  artifact page, and keeps it updated as steps finish. Skip trivial tasks (typo, one-line change,
  dep bump).
---

# Pawa plan

The user plans best from pictures. You write a small JSON plan; `scripts/pawa-plan.mjs` lays it out and renders
the page. **Never hand-draw SVG and never read the generated HTML.** Both waste tokens, and the
renderer already handles layout, wrapping, themes and legends.

## 1. Pick the views

Use the fewest views that answer the questions that are still open (usually 1 or 2, never more than 3).

| Open question | View (`type`) |
|---|---|
| What does "done" include? (default) | `tree` |
| How does it work today, and what changes? Bugs and behaviour changes | `flow` |
| What order? What can run in parallel? 5+ remaining parts, or more than one owner | `deps` |
| Am I solving the right problem? Vague or oversized ask | `ladder` |
| What could go wrong? Releases, migrations, risky changes | `risks` |

Usual combinations: a bug fix gets `tree` + `flow`. A feature gets `tree`, plus `deps` once it's big.
A release gets `deps` + `risks`.

## 2. Gather facts cheaply

- Issue: `gh issue view N --json title,body` or the ClickUp task (skim; do not quote).
- Progress: `git log --oneline <base>..HEAD` and `git diff --stat <base>...HEAD`.
- Siblings of changed code: one targeted `grep -rn` for callers.

Mark a step `done` only when a commit or file proves it. Never invent work. Put an open decision
in as a `todo` labelled `Decide: …`.

## 3. Write the JSON

Path: `~/.claude-work/pawa-plans/<slug>.json`, with slug = issue number + 2-3 words
(`2010-queue-cleanup`). **If the file exists, edit it** (flip statuses, add steps) instead of
starting over. It is the plan's memory between sessions.

Top level: `title` (2-4 word name), `eyebrow` (`Issue #N · branch X`), `heading`, `summary`
(1-2 sentences), `next` (the single next action), `views[]`, `artifact` (URL, set after the first publish).
Every view also takes an optional `title` and `note` (one line shown under the diagram).

- **tree**: `goal`, `children[]` of `{label, status?, children?}`. Parent status and progress are
  derived, so set `status` on leaves only. Keep it to 3 levels deep with 2-5 children each.
- **flow**: `lanes[]` (actors), `panels[]` of `{title, steps[]}`; step = `{lane, text, state?}`.
  `lane` is a lane name, an index or `"all"` (spans every lane). `state`: `plain` | `bad` | `good`.
  Use two panels, `Before` and `After`. Steps are in time order.
- **deps**: `nodes[]` of `{id, label, note?, status?, after?: [ids], size?}`. `size` is a relative
  effort (default 1). The critical path is computed from it, so give the slow step a bigger `size`.
- **ladder**: `task`, `why[]` (nearest goal first), `how[]` (2-4 alternative approaches).
- **risks**: `risks[]` of `{text, likelihood: 1-3, impact: 1-3, mitigation?, status?}`. Set
  `status: "done"` once mitigated.

`status`: `done` | `doing` | `todo` (default) | `blocked`.
Labels: ≤ 8 words, verb-first for steps, `backticks` for code. Plain words, no em-dashes.

## 4. Render and publish

```bash
node <skill-dir>/scripts/pawa-plan.mjs ~/.claude-work/pawa-plans/<slug>.json -o <scratchpad>/<slug>.html
```

`<skill-dir>` is this skill's folder: `~/.claude/skills/pawa-plan` in Claude, `~/.codex/skills/pawa-plan` in Codex. It prints the HTML path. If it prints errors instead, fix the JSON and rerun. Then publish:

- **First time:** publish the HTML with `icon: "diagram"` and a one-sentence `description`. Save the
  returned URL into the JSON as `"artifact"`.
- **Same session:** republish the same `file_path` to keep the URL.
- **Later session:** read the artifact first (`action: "read"`), then publish with `url` set to `artifact`.

## 5. Reply

Give the link plus 2-4 bullets: where the task stands, the next step, and anything the picture
exposed (a missed sibling, a blocker, a long critical path). Don't restate the diagram. To explain why something broke, use [`pawa-explain`](../pawa-explain/).

## Keeping it current

When a step finishes in a session that has a plan, flip its status, re-render and republish.
Don't ask first; it's cheap. Sample: `examples/2010-queue-cleanup.json` exercises every view.
Read it only if the schema above leaves you unsure (it is a WordPress sample; use it for format only).
