#requires -Version 5.1
<#
.SYNOPSIS
    Finds the Backoffice form behind a request, by type name or by on-screen title, without dumping all forms.

.EXAMPLE
    find-forms.ps1 -Name cashbook              # type names containing "cashbook"
    find-forms.ps1 -Title "Account Types"      # forms whose window title contains this text
    find-forms.ps1 -Name banking -Kind wpf
#>
param(
    [string]$Name,
    [string]$Title,
    [ValidateSet('wpf', 'winforms')][string]$Kind,
    [string]$Exe = 'D:\cp\pp\pawapos-bo\bin\Debug\Pawapos.exe',
    [string]$Source = 'D:\cp\pp\pawapos-bo'
)

$ErrorActionPreference = 'Stop'

if (-not $Name -and -not $Title) {
    throw 'Give -Name (type name fragment) and/or -Title (on-screen title fragment).'
}
if (-not (Test-Path -LiteralPath $Exe)) {
    throw "Build first: $Source\scripts\build.cmd pawapos-bo ($Exe not found)"
}

# The tool writes all ~600 forms; cache them and refresh only when the exe is newer, so the list is never stale.
$cache = Join-Path ([IO.Path]::GetTempPath()) 'pawa-screenshot-forms.json'
if (-not (Test-Path $cache) -or (Get-Item $cache).LastWriteTime -lt (Get-Item $Exe).LastWriteTime) {
    $process = Start-Process -FilePath $Exe -ArgumentList '--screenshot-list', "`"$cache`"" -PassThru
    if (-not $process.WaitForExit(60000)) { try { $process.Kill() } catch { }; throw 'The form list did not complete within 60 s.' }
}
$forms = Get-Content $cache -Raw | ConvertFrom-Json

$titleMatches = @{}
if ($Title) {
    # Forms pass their title to the base constructor: base(nameof(X), "Cashbook Account Types").
    $pattern = 'base\(.*"[^"]*' + [regex]::Escape($Title) + '[^"]*"'
    Get-ChildItem -Path $Source -Filter *.cs -Recurse -File |
        Where-Object { $_.FullName -notmatch '\\(obj|bin|packages)\\' } |
        Select-String -Pattern $pattern -List |
        ForEach-Object {
            $class = Select-String -Path $_.Path -Pattern 'class\s+(\w+)' -List
            if ($class) { $titleMatches[$class.Matches[0].Groups[1].Value] = $_.Line.Trim() }
        }
}

$result = $forms | Where-Object {
    (-not $Kind -or $_.kind -eq $Kind) -and
    ((-not $Name -or $_.name -like "*$Name*") -and (-not $Title -or $titleMatches.ContainsKey($_.name)))
} | ForEach-Object {
    [pscustomobject]@{
        name = $_.name; kind = $_.kind; namespace = $_.namespace
        registered = $_.registered; parameterless = $_.parameterlessConstructor
        titleLine = $titleMatches[$_.name]
    }
}

if (-not $result) { Write-Output 'No matching form. Try a shorter fragment, or ask the user which screen they mean.'; exit 0 }
$result | ConvertTo-Json -Depth 3
