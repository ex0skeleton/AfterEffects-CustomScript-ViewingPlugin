$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$extSrc = Join-Path $scriptDir "com.nmohammad.customscript"
if (-not (Test-Path $extSrc)) {
    Write-Error "Extension folder not found at: $extSrc"
    exit 1
}

$cepRoot = Join-Path $env:APPDATA "Adobe\CEP\extensions"
$extDst  = Join-Path $cepRoot "com.nmohammad.customscript"

New-Item -ItemType Directory -Force -Path $cepRoot | Out-Null
if (Test-Path $extDst) {
    Remove-Item $extDst -Recurse -Force
}
Copy-Item $extSrc $extDst -Recurse -Force

# Enable Adobe CEP PlayerDebugMode for unsigned local panels (CC 2019 - CC 2025+)
foreach ($ver in @("CSXS.9", "CSXS.10", "CSXS.11", "CSXS.12", "CSXS.13")) {
    $regPath = "HKCU:\Software\Adobe\$ver"
    New-Item -Path $regPath -Force | Out-Null
    Set-ItemProperty -Path $regPath -Name "PlayerDebugMode" -Value "1" -Type String
}

Write-Host ""
Write-Host "Installed Custom Script extension to:" -ForegroundColor Green
Write-Host "  $extDst"
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. Restart Adobe After Effects."
Write-Host "  2. Open: Window -> Extensions -> Custom Script"
Write-Host ""
