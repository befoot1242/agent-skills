param(
    [switch]$Project
)

$manifestPath = Join-Path $PSScriptRoot "sources.json"
$manifest = Get-Content -Raw -Path $manifestPath | ConvertFrom-Json
$sources = @()
$skillsDirectory = Join-Path $PSScriptRoot "skills"
$npxCommand = if ($env:OS -eq "Windows_NT") { "npx.cmd" } else { "npx" }

if (Test-Path $skillsDirectory) {
    $localSkills = Get-ChildItem -Path $skillsDirectory -Filter "SKILL.md" -File -Recurse
    if ($localSkills.Count -gt 0) {
        $sources += $PSScriptRoot
    }
}

$sources += @($manifest.repositories)

foreach ($source in $sources) {
    $arguments = @("skills", "add", $source)
    if (-not $Project) {
        $arguments += "--global"
    }

    & $npxCommand @arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to install skills from '$source' (exit code $LASTEXITCODE)."
    }
}
