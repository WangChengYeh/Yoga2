# Builds the Windows app (web files inside; the AI runs natively through Google's LiteRT-LM C
# library, litert-lm.dll; no AI model: the app downloads Gemma 4 E2B on first use, with the
# person's OK) and packs:
#   - Yoga2-<version>-windows.zip  (portable: unzip, run Yoga2.exe)
#   - Yoga2-<version>-windows.msix (unsigned, for Microsoft Store upload; the Store signs it)
# Run on Windows (GitHub Actions: .github/workflows/windows.yml) after `npm run build`.
#   pwsh windows/package.ps1 [-Out windows/out] [-SelfTest]
param([string]$Out = "windows/out", [switch]$SelfTest)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
$version = (Get-Content package.json | ConvertFrom-Json).version
# A fresh output folder named for this build (never an existing one).
$Out = Join-Path $Out "v$version"
New-Item -ItemType Directory -Force $Out | Out-Null
$app = Join-Path $Out "Yoga2"
dotnet publish windows/Yoga2/Yoga2.csproj -c Release -o $app -p:Version=$version
Copy-Item -Recurse dist (Join-Path $app "web")
Remove-Item -Recurse -Force (Join-Path $app "web/vendor/litert-lm/wasm")  # the web's AI (123 MB): the app's AI is native, the page never loads this here
# LiteRT-LM C library (Apache-2.0), the same v0.20.1 as the other apps; checksum checked.
$lrt = ".cache/litertlm/0.20.1"; $lrtZip = "$lrt/litert_lm_c_api-1.1.0.zip"
New-Item -ItemType Directory -Force $lrt | Out-Null
if (-not (Test-Path $lrtZip)) { Invoke-WebRequest -Uri "https://github.com/google-ai-edge/LiteRT-LM/releases/download/v0.20.1/litert_lm_c_api-1.1.0.zip" -OutFile $lrtZip }
if ((Get-FileHash $lrtZip -Algorithm SHA256).Hash -ne "0868EBC7862BD75DBA0199458B03F6CF8DAEFFB64024ECAEF29C763AB1A5157D") { Remove-Item $lrtZip; throw "litert_lm_c_api checksum mismatch" }
Expand-Archive -Force $lrtZip "$lrt/c_api"
Copy-Item "$lrt/c_api/lib/windows_x86_64/bin/litert-lm.dll" $app
Copy-Item -Recurse windows/licenses (Join-Path $app "licenses")  # .NET and WebView2 (#2435); the rest is in web/licenses

$wrong = $null
if ($SelfTest) {
  $report = Join-Path (Resolve-Path $Out) "self-test.json"
  $p = Start-Process -FilePath (Join-Path $app "Yoga2.exe") -ArgumentList "--self-test", "`"$report`"" -PassThru
  if (-not $p.WaitForExit(1200000)) { $p.Kill(); $p.WaitForExit(); $wrong = "Self-test did not finish in 20 minutes" }
  if (Test-Path $report) { Get-Content $report } else { $wrong = "No self-test report" }
  if (-not $wrong -and $p.ExitCode -ne 0) { $wrong = "Self-test failed (exit $($p.ExitCode))" }
}

$zip = Join-Path $Out "Yoga2-$version-windows.zip"
Compress-Archive -Path $app -DestinationPath $zip -CompressionLevel Fastest

# MSIX for the Microsoft Store.
$layout = Join-Path $Out "msix"; Copy-Item -Recurse $app $layout
New-Item -ItemType Directory -Force (Join-Path $layout "Assets") | Out-Null
Copy-Item windows/msix/Assets/* (Join-Path $layout "Assets")
$parts = $version.Split(".")
(Get-Content windows/msix/AppxManifest.xml -Raw).Replace("VERSION", "$($parts[0]).$($parts[1]).$($parts[2]).0") | Set-Content (Join-Path $layout "AppxManifest.xml") -Encoding utf8
$makeappx = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\makeappx.exe" | Sort-Object FullName | Select-Object -Last 1
& $makeappx.FullName pack /d $layout /p (Join-Path $Out "Yoga2-$version-windows.msix") /o
Get-ChildItem $Out -File | Format-Table Name, Length
# Packed all the same, to look at; but a self-test that failed is a failed run (issue 2666: it was a yellow line in a green one).
if ($wrong) { throw $wrong }
