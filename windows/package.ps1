# Builds the Windows app with everything inside (web files + AI model) and packs:
#   - Yoga2-<version>-windows-<model>.zip  (portable: unzip, run Yoga2.exe)
#   - Yoga2-<version>-windows-<model>.msix (unsigned, for Microsoft Store upload; the Store signs it)
# Run on Windows (GitHub Actions: .github/workflows/windows.yml) after `npm run build`.
#   pwsh windows/package.ps1 -Model 1.5B [-Out windows/out] [-SelfTest]
param([string]$Model = "1.5B", [string]$Out = "windows/out", [switch]$SelfTest)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
$version = (Get-Content package.json | ConvertFrom-Json).version
$id = "Qwen2.5-$Model-Instruct-q4f32_1-MLC"   # f32: runs on every WebGPU GPU
node scripts/prepare-app-ai.mjs --model $Model --half f32 | Select-Object -Last 1
# A fresh output folder named for this build (never an existing one).
$Out = Join-Path $Out "v$version-$Model"
New-Item -ItemType Directory -Force $Out | Out-Null
$app = Join-Path $Out "Yoga2"
dotnet publish windows/Yoga2/Yoga2.csproj -c Release -o $app -p:Version=$version
Copy-Item -Recurse dist (Join-Path $app "web")
$ai = Join-Path $app "web/ai"; New-Item -ItemType Directory -Force $ai | Out-Null
foreach ($part in "web-llm", "lib", "models") { Copy-Item -Recurse ".cache/app-ai/$id/$part" $ai }
Copy-Item ".cache/app-ai/$id/manifest.json" $ai

if ($SelfTest) {
  $report = Join-Path (Resolve-Path $Out) "self-test.json"
  $p = Start-Process -FilePath (Join-Path $app "Yoga2.exe") -ArgumentList "--self-test", "`"$report`"" -PassThru
  if (-not $p.WaitForExit(1200000)) { $p.Kill(); Write-Warning "Self-test did not finish in 20 minutes" }
  if (Test-Path $report) { Get-Content $report } else { Write-Warning "No self-test report" }
  if ($p.ExitCode -ne 0) { Write-Warning "Self-test failed (exit $($p.ExitCode))" }
}

$zip = Join-Path $Out "Yoga2-$version-windows-$Model.zip"
Compress-Archive -Path $app -DestinationPath $zip -CompressionLevel Fastest

# MSIX for the Microsoft Store.
$layout = Join-Path $Out "msix"; Copy-Item -Recurse $app $layout
New-Item -ItemType Directory -Force (Join-Path $layout "Assets") | Out-Null
Copy-Item windows/msix/Assets/* (Join-Path $layout "Assets")
$parts = $version.Split(".")
(Get-Content windows/msix/AppxManifest.xml -Raw).Replace("VERSION", "$($parts[0]).$($parts[1]).$($parts[2]).0") | Set-Content (Join-Path $layout "AppxManifest.xml") -Encoding utf8
$makeappx = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\makeappx.exe" | Sort-Object FullName | Select-Object -Last 1
& $makeappx.FullName pack /d $layout /p (Join-Path $Out "Yoga2-$version-windows-$Model.msix") /o
Get-ChildItem $Out -File | Format-Table Name, Length
