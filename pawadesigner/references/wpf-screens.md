# WPF screens

For Back Office WPF screens and their previews. Colours and roles are in [buttons-dropdowns](buttons-dropdowns.md); theme keys are in `Wpf\Styles\BackofficeTheme.xaml`. Copy a comparable screen before inventing: `CustomerOrderAnalysisView` for enquiries, `SopItemDialog` for dialogs, `SopOrderView` for entry.

## Structure

- `BackofficeScreenShell` or `ScreenHeader`: title left, subtitle right, title case (`Delivery Note DN0412`, not all caps). Dialogs use the same header. No extra accent lines.
- Body order: common filters and main action; view tabs; that view's filters with Search docked right; grid; summary cards; footer. Filter rows wrap, never run past the window.
- Date filters: shared `Date range` preset, then `Date from` / `Date to`.

## Choosing a control

| Need | Control |
| --- | --- |
| Switch views | Underline tabs: horizontal `ListBox`, items `BasedOn` `SourceTab` with padding 9,8, rule under the strip |
| Toggle a value or row filter (Incl/Excl, All/Valid/Cancelled) | `SegmentedControl` |
| Choose form mode | `StateSelectorButton`, `Tag="New"` or `"Edit"`, View untagged (dark), in its own strip under the header. Never identical grey buttons |
| Code with a search | `LookupCodeField`: separate grey `...` button, 34x28, 5px from the box. Never a drawn or joined variant |
| Command | `CommandButton` with an explicit `Role` |

## Draw the real controls

In a preview, copy each control from its source (`Wpf\Controls`, `Wpf\Styles`), never from memory or browser defaults:

| Control | Looks like |
| --- | --- |
| `DateField` | Calendar button inside the box; 125 wide so the year is not clipped |
| `SearchableComboBox` | White box, thin grey chevron |
| `CommandButton` | 36 high, 10.67px; disabled `#E4E5E7`, border `#D7D9DB`, text `#656A72` |
| Field label | 11px `#424B55` |
| `ReadOnlyGrid` | 34px rows and header, header 11px semibold |

## Commands

- Footer, left to right: utilities, Close, principal command. A dialog's Delete docks left.
- Label it `Close`, not `Exit`. Abandon is a cancel: black.
- One orange action per area; a Refresh beside a different principal command (Proceed) is grey.

## Audit a preview before showing it

Source reading misses blank and clipped states. Screenshot every screen, tab, dialog and initial state (headless Edge `--screenshot`; drive states with a script appended to a temporary copy), and look at each:

- [ ] The first load shows data and correct enabled/disabled commands, without a click.
- [ ] Nothing is clipped, overflowing or wrapping unintentionally.
- [ ] Controls, roles, colours, footer order and labels match the tables above.
- [ ] The same thing looks and is named the same across screens.

This covers the HTML preview only; the [verification policy](designer-workflow.md) still governs application UI.
