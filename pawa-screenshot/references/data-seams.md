# Making a screen render without a database

Read this when `capture.ps1` returns `NEEDS_SEAM` or `FAILED`.

Goal: the screen shows believable data **without a database**, with the least possible change to product code.
Do not stub `Db`, `Pos`, `Init` or other globals to force a screen through. If a screen needs more than a data seam
(login, branch, permissions), stop and tell the user what it needs.

## Recipe

1. Read the view's `ViewLoaded` and the loader it calls; find the one or two repository calls that feed the screen.
2. Add an **optional, internal** injection point and leave default behaviour untouched. Mirror
   `BankingHistoryView` (`preview` flag with `InitializePreview` / `PopulatePreview`) or the list-source seam below.
3. Register a factory in `Forms` in `ScreenshotHelper.cs` that builds the form with **fixture data** (plausible codes and
   amounts, nothing real). Forms with a parameterless constructor are found by reflection and need no entry unless they
   need a seam or arguments.
4. Rebuild, run `capture.ps1`, require `warnings` empty and **view the PNG**.
5. Tell the user exactly which product files you changed. Several may already hold uncommitted work: touch only the
   lines the seam needs.

## Worked example: `CbAccountTypes`

View (`Cb\transactions\CbAccountTypesView.xaml.cs`):

```csharp
private readonly Func<DataTable> _listSource;

internal CbAccountTypesView(Func<DataTable> listSource) : this() { _listSource = listSource; }

// in the loader:
_types = _listSource != null ? _listSource() : _repository.List();
```

Host form (`Cb\CbAccountTypes.cs`):

```csharp
internal CbAccountTypes() : this(null) { }
internal CbAccountTypes(System.Func<System.Data.DataTable> listSource) : base(nameof(CbAccountTypes), "Cashbook Account Types")
{ /* ... */ var view = new transactions.CbAccountTypesView(listSource); HostView(view); }
```

Registry (`ScreenshotHelper.cs`): `["CbAccountTypes"] = () => new Bo.Cb.CbAccountTypes(SampleAccountTypes),` with
`SampleAccountTypes()` returning a `DataTable` of fixture rows. For an async view with a repository, inject the
repository (interface) instead of a `Func`.

## Registering a form that needs constructor arguments

`["MyDialog"] = () => new MyDialog(new DateTime(2026, 12, 15), "Main Till"),`

## Tool flags and exit codes

`Pawapos.exe --screenshot <FormTypeName> <out.png> [--annotate spec.json] [--wait ms]` and
`--screenshot-list <forms.json>`. Exit: `0` ok, `1` bad arguments, `2` annotated but a control was not found,
`3` form could not be created or threw (see `<out>.error.txt`), `4` 45 s watchdog (modal dialog or database wait).
Outputs beside `<out.png>`: `.controls.json` (`warnings` = visible error banners, plus every named control with
pixel bounds), `.annotated.png`, `.annotations.md`, `.result.json`, `.error.txt`.

## How it renders (debugging)

- WinForms: `PrintWindow` on the off-screen window (captures SfForm chrome; `DrawToBitmap` misses it).
- WPF: DWM does not compose off-screen windows, so `PrintWindow` returns black. The tool renders each `ElementHost`
  view from its visual tree (`RenderTargetBitmap`), paints it over the form bitmap, and takes control bounds from the
  visual tree. If a WPF image is black or bounds look shifted, look at `OverlayWpf` / `CollectWpf`.
