---
name: pawa-screenshot
description: >-
  Use when producing, refreshing or annotating screenshots of PawaPos Backoffice screens (WinForms dialogs and
  WPF views) for documentation, manuals, release notes or issues, or when asked to "screenshot", "capture",
  "annotate" or "add callouts" without running the whole app. Finds the right form, checks it renders realistic
  data, adds a data seam if it does not, and writes numbered annotations from a JSON spec.
---

# PawaPos screenshots and annotations

`Pawapos.exe` can render one form to a PNG with no login, shell or database, then draw numbered callouts on it.
**You** pick the screen, make it render properly, and write the annotation spec; the tool only renders.
Callouts attach to control names, never coordinates, so they survive layout changes.

`<skill-dir>` is this skill's folder: `~/.claude/skills/pawa-screenshot` in Claude, `~/.codex/skills/pawa-screenshot`
in Codex. Run the `.ps1` scripts with `pwsh` or `powershell -File`. Tool source: `D:\cp\pp\pawapos-bo\classes\ScreenshotHelper.cs` and `ScreenshotAnnotator.cs`.

## Workflow

1. **Build** if `bin\Debug\Pawapos.exe` is missing or the source changed: `D:\cp\pp\pawapos-bo\scripts\build.cmd pawapos-bo`.
   `error CS` lines are real; a lone `MSB3027` means Backoffice is running and holds the exe: do not kill it, copy
   `bin\Debug` plus `obj\x86\Debug\Pawapos.exe` to the scratchpad and pass `-Exe` to the scripts.
2. **Find the screen. Never guess a form name from the user's wording.**
   `<skill-dir>/scripts/find-forms.ps1 -Title "<on-screen title>"` or `-Name <fragment> [-Kind wpf|winforms]`.
   If several fit or none, ask the user which one.
3. **Probe it.** `<skill-dir>/scripts/capture.ps1 -Form <Name> -Out <scratch>/probe/<name>.png`, then **look at the PNG**.

   | verdict | meaning | next |
   |---|---|---|
   | `READY` | renders, no error banner | view the PNG; if the data looks realistic, go to 4 |
   | `NEEDS_SEAM` | an error banner is showing or it took 8 s or more (database wait) | `references/data-seams.md` |
   | `FAILED` | exit 3 or 4: constructor needs arguments, touches `Db`/`Pos`/`Init`, or opened a dialog | read `error`; register with fixture arguments or add a seam (`references/data-seams.md`) |
   | `FIX_SPEC` | annotated, but a control name was not found | fix names from `controls.json` |

   An error banner or empty grid is **not** a valid documentation image even though a PNG exists. `READY` only rules out
   what a program can detect: you still have to view the image.
4. **Read the source** (form and view handlers) so legend text states what controls really do.
5. **Annotate.** Write `<screen>.spec.json`, then `capture.ps1 -Form <Name> -Out <final>.png -Spec <spec>`.
   Check `missingControls`, then **view `<final>.annotated.png`**: every badge on the intended control, none hiding
   text, none clipped. Adjust `badge` and re-run until clean.
6. **Deliver** (see Output) with the legend (`<final>.annotations.md`) as a numbered list under the image.

Names come from `<out>.controls.json`. WPF elements are listed by `x:Name`; duplicates become `Name`, `Name#2`, `Name#3`
in tree order. Template internals (`border`, `Frame`, `Surface`, `DGR_Border`) are noise: use the owning control
(`FromDate`, `RefreshButton`, `Records`).

## Spec

```json
{ "callouts": [
  { "control": "CodeText", "text": "Short code that identifies the account type." },
  { "control": "SaveButton", "text": "Saves the new or edited account type.", "badge": "topright" },
  { "rect": [22, 150, 300, 20], "text": "Only when no control fits." }
] }
```

`badge`: `topleft` (default), `topright`, `bottomleft`, `bottomright`, `left`, `right`. Numbered in listed order; text goes
only in the legend, never into the image.

## Annotation rules

- **Order = the order a user works**, top-left to bottom-right, ending with the commit action.
- **3 to 7 callouts.** Skip titles, decorative labels and panels.
- **Purpose and consequence, not appearance.** "Reopens this day and any later closed days." not "The blue button."
  One sentence each; mention required fields, permissions, irreversible effects.
- **Only state behaviour you confirmed in the source.** Never invent rules ("must be unique", "required"); if unsure,
  leave it out or ask.
- **On-screen wording only**: no control names, class names or internal codes in legend text.
- **Badges off text**; use `right` or `topright` for wide or tall controls and grids.
- **Fixture data only.** Never capture real customer, staff or financial data.

## Output

- Images go under `docs\screenshots\<area>\` in `pawapos-bo`: `<screen>.png` (clean), `<screen>.annotated.png`, and
  `<screen>.spec.json` beside them so a UI change is one re-run away.
- Do not commit generated `controls.json`, `result.json`, `annotations.md`, `error.txt`.
- Commit only when asked.

## Limits

Static image at the machine's DPI scaling (keep 100%); no hover, focus or open dropdowns. WinForms dialogs may show a
thin dark edge top and left. Rendering internals and tool flags: `references/data-seams.md`.
