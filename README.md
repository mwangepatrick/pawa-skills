# pawa-skills

A collection of reusable Claude Code skills for PawaPos and related projects. Built by [mwangepatrick](https://github.com/mwangepatrick).

## Skills in This Collection

### [pawalogic](./pawalogic/)
Find Pawa classes and code owners, understand cross-repository project relationships,
and place new logic using current architecture and source evidence. Includes a local,
bounded lookup utility for both `D:\cp\pp` and `D:\cp\wpf`.

**Use when:** Finding business logic, disambiguating projects, locating authoritative
implementations, or choosing an existing project and namespace for new code.

**Validation:** [Coverage, checks and known gaps](./pawalogic/references/validation.md).

### [pawapos-debugging](./pawapos-debugging/)
Investigate PawaPos failures using project log memory, local Windows evidence,
build provenance and the `diagnosing-bugs` workflow. Consults
[`pawa-monitor`](./pawa-monitor/) when remote evidence is needed or requested.

**Use when:** Debugging PawaPos errors, failed GL previews/posting, crashes,
incorrect results or slow operations. Start with the affected repository's
`docs/agents/debugging.md`; monitoring connections remain optional.

### [pawa-docs](./pawa-docs/)
Create, update, review, draft, or publish PawaPos customer articles for docs.cosmopawa.com. Includes source/configuration evidence requirements, category and duplicate checks, the Heroic Knowledge Base workflow, and a validated worked example.

**Use when:** Handling customer documentation for docs.cosmopawa.com.

**Validation:** [Evidence, behavioral evaluation and limitations](./pawa-docs/references/validation-report.md).

**WordPress connection:** [pawa-wp](./pawa-wp/) is a documentation-only MCP for this site's Heroic KB articles. REST handles article management; the browser verifies rendering and category placement. Setup and live access verification are separate from installing the skill.

### [pawa-plan](./pawa-plan/)
Draw a task plan as high-level diagrams (issue tree, before/after flow, dependency map, abstraction ladder, pre-mortem) on one private artifact page, kept updated as steps finish. A small JSON file is rendered by `scripts/pawa-plan.mjs`; no hand-written HTML.

**Use when:** Planning a task, picking up an issue or branch, scoping a fix, or asked to "plan", "draw" or "map" work.

### [pawa-explain](./pawa-explain/)
Draw the proven root cause of a failure on one private artifact page: what the thing does, causes ruled out, the state change that breaks it, conditions, fix options and evidence. Rendered by `scripts/pawa-explain.mjs`.

**Use when:** Explaining why a bug, failing test, CI run or incident happened. Planning the fix is `pawa-plan`.

### [pawa-screenshot](./pawa-screenshot/)
Capture and annotate PawaPos Backoffice screens (WinForms dialogs and WPF views) for documentation without running the whole app. `Pawapos.exe --screenshot` renders one form to a PNG with fixture data and draws numbered callouts from a JSON spec; the skill finds the right form, probes whether it renders realistic data, adds a data seam when it does not, and writes the annotation legend. Includes `scripts/find-forms.ps1` and `scripts/capture.ps1`.

**Use when:** Producing or refreshing screenshots for manuals, release notes or issues, or asked to "screenshot", "capture" or "annotate" a screen.

### 1. [pawadesigner](./pawadesigner/)
Form design skill for PawaPos project—design Syncfusion-based forms with hard rules for components, styling, date formats, and accessibility.

**Use when:** Designing any form (login, data entry, configuration, dialogs)

**Key features:**
- Complexity assessment rubric (Haiku/Sonnet/Opus model selection)
- Syncfusion component reference with sub-documentation
- Validation pattern taxonomy
- ThemeManager.cs integration
- Mandatory app-wide button roles and interaction states; uppercase dropdown labels kept separate from underlying values
- Hard rules enforcement (no DevComponents, no Sizeable mode, dd/MM/yyyy dates)

**Sub-references:**
- [Button and dropdown standards](./pawadesigner/references/buttons-dropdowns.md) — Required semantic button styles, disabled states, and uppercase display/value separation
- [SfDateTimePicker](./pawadesigner/references/sfdatetimepicker.md) — Date picker patterns, validation, accessibility

---

## Installation

### Option A: Manual Installation (Quick)

1. Clone this repo:
   ```bash
   git clone https://github.com/mwangepatrick/pawa-skills.git D:\cp\pp\pawa-skills
   ```

2. Create symlink to global skills directory:
   ```bash
   # PowerShell (Admin)
   New-Item -ItemType SymbolicLink -Path "$env:USERPROFILE\.claude\skills\pawadesigner" -Target "D:\cp\pp\pawa-skills\pawadesigner" -Force
   ```

   **OR** copy directly:
   ```bash
   xcopy "D:\cp\pp\pawa-skills\pawadesigner" "$env:USERPROFILE\.claude\skills\pawadesigner" /E /I
   ```

3. Verify installation:
   ```bash
   ls $env:USERPROFILE\.claude\skills\pawadesigner
   # Should show: SKILL.md, references/
   ```

### Option B: Automated Installation (Recommended)

Run the install script:
```bash
cd D:\cp\pp\pawa-skills
./install.ps1
```

(Script coming soon — manually install for now)

---

## Usage

In Claude Code, the skills are automatically available when installed locally.

**Example:** Type `/pawadesigner` or mention "form design" and Claude will suggest the skill.

**Updating skills:**
```bash
cd D:\cp\pp\pawa-skills
git pull origin main
# Reinstall if needed
```

---

## Contributing

To add new skills or improve existing ones:

1. Create a new skill directory: `D:\cp\pp\pawa-skills/<skill-name>/`
2. Follow the structure:
   ```
   <skill-name>/
     SKILL.md              # Main skill file (required)
     references/
       <component-1>.md    # Optional sub-references
       <component-2>.md
   ```
3. Commit and push to GitHub:
   ```bash
   git add .
   git commit -m "Add pawadesigner skill"
   git push origin main
   ```

---

## Structure

```
pawa-skills/
  README.md                    (this file)
  LICENSE                      (coming soon)
  .gitignore
  pawadesigner/
    SKILL.md                   (main skill)
    references/
      sfdatetimepicker.md      (component sub-reference)
  <future-skills>/
    SKILL.md
    references/
```

---

## License

(To be decided — MIT, CC-BY, or internal use only?)

---

## Support

For issues, questions, or contributions: Create an issue on GitHub or reach out to mwangepatrick.

---

**Last updated:** 2026-08-06  
**Skills installed:** 1 (pawadesigner)

### YouTube video workflow
For configuring the community YouTube MCP and adding videos to docs articles, see [pawa-docs YouTube workflow](./pawa-docs/references/youtube-mcp.md). OAuth secrets and tokens stay local and must never be committed.
