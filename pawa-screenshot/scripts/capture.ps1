#requires -Version 5.1
<#
.SYNOPSIS
    Captures (and optionally annotates) one PawaPos Backoffice screen and prints a compact JSON verdict.

.EXAMPLE
    capture.ps1 -Form CbAccountTypes -Out C:\scratch\probe\account-types.png
    capture.ps1 -Form CbAccountTypes -Out docs\screenshots\cashbook\account-types.png -Spec account-types.spec.json
#>
param(
    [Parameter(Mandatory)][string]$Form,
    [Parameter(Mandatory)][string]$Out,
    [string]$Spec,
    [int]$Wait = 1200,
    [string]$Exe = 'D:\cp\pp\pawapos-bo\bin\Debug\Pawapos.exe',
    [int]$TimeoutSeconds = 70
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $Exe)) {
    [pscustomobject]@{ verdict = 'NO_EXE'; hint = "Build first: D:\cp\pp\pawapos-bo\scripts\build.cmd pawapos-bo ($Exe not found)" } | ConvertTo-Json
    exit 1
}

$full = [IO.Path]::GetFullPath($Out)
$dir = Split-Path -Parent $full
$stem = Join-Path $dir ([IO.Path]::GetFileNameWithoutExtension($full))
New-Item -ItemType Directory -Force -Path $dir | Out-Null

# Remove stale outputs so an old image is never mistaken for this run's result.
foreach ($suffix in '.png', '.annotated.png', '.controls.json', '.result.json', '.annotations.md', '.error.txt') {
    Remove-Item -LiteralPath ($stem + $suffix) -Force -ErrorAction SilentlyContinue
}

$arguments = @('--screenshot', $Form, "`"$full`"", '--wait', $Wait)
if ($Spec) { $arguments += @('--annotate', "`"$([IO.Path]::GetFullPath($Spec))`"") }

$clock = [Diagnostics.Stopwatch]::StartNew()
$process = Start-Process -FilePath $Exe -ArgumentList $arguments -PassThru
$hung = -not $process.WaitForExit($TimeoutSeconds * 1000)
if ($hung) { try { $process.Kill() } catch { } }
$seconds = [math]::Round($clock.Elapsed.TotalSeconds, 1)
$exit = if ($hung) { -1 } else { $process.ExitCode }

$meaning = @{
    0 = 'ok'; 1 = 'bad arguments'; 2 = 'annotated, but a control name was not found'
    3 = 'form could not be created or threw while rendering'; 4 = 'watchdog: probably a modal dialog or a database wait'
    -1 = "no exit within $TimeoutSeconds s (killed)"
}

$summary = [ordered]@{
    form = $Form; exit = $exit; meaning = $meaning[$exit]; seconds = $seconds
    image = $null; annotated = $null; controls = 0; warnings = @(); missingControls = @(); error = $null
}

if (Test-Path ($stem + '.png')) { $summary.image = $stem + '.png' }
if (Test-Path ($stem + '.annotated.png')) { $summary.annotated = $stem + '.annotated.png' }

if (Test-Path ($stem + '.controls.json')) {
    $controls = Get-Content ($stem + '.controls.json') -Raw | ConvertFrom-Json
    $summary.controls = @($controls.controls).Count
    $summary.warnings = @($controls.warnings)
}
if (Test-Path ($stem + '.result.json')) {
    $summary.missingControls = @((Get-Content ($stem + '.result.json') -Raw | ConvertFrom-Json).missingControls)
}
if (Test-Path ($stem + '.error.txt')) {
    $summary.error = (Get-Content ($stem + '.error.txt') -Raw).Trim().Split("`n")[0..3] -join ' | '
}

# READY still needs a human look at the PNG: this only rules out the failures a program can detect.
$summary.verdict =
    if ($exit -ne 0 -and $exit -ne 2) { 'FAILED' }
    elseif (-not $summary.image) { 'FAILED' }
    elseif ($summary.warnings.Count -gt 0 -or $seconds -ge 8) { 'NEEDS_SEAM' }
    elseif ($exit -eq 2) { 'FIX_SPEC' }
    else { 'READY' }

$summary | ConvertTo-Json -Depth 4
