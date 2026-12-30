# Preview and approval

For substantial UI changes, complete this loop before editing application UI or Designer files:

1. Read only the affected form, relevant shared APIs and standards. Preserve its arrangement and existing behavior outside the requested change.
2. Create or update a lightweight, standalone local HTML preview with representative sample data. Match the proposed fields, grouping, control roles, uppercase dropdown labels, date formats, spacing, footer and relevant permission/disabled states. Follow the existing presentation references rather than copying their rules here. Keep preview artifacts separate from application source; reuse them without adding frameworks, dependencies or build steps.
3. Open the HTML in the default browser (`Start-Process -FilePath <absolute-html-path>` on Windows), and provide its file link. A browser preview must work independently of inline visualization support. If opening is unavailable, explain that and provide the file; offer a static alternative. Before presenting it, run the [preview audit](wpf-screens.md#audit-a-preview-before-showing-it).
4. Invite feedback, revise the same preview and reopen it until the user explicitly approves the layout. Written requirements or general implementation approval alone do not approve an unseen layout. Carry matching preview approval forward; request review again only for material departures from it.

Opening this preview presents the design for user review; it does not authorize automated application UI checks. The preview does not establish working controls, security or persistence. Follow the [verification policy](designer-workflow.md) after implementation.
