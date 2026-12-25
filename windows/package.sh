#!/bin/sh
# Builds and packs the Windows app on a Mac (or Linux), the same files as package.ps1 makes
# on Windows:
#   - Yoga2-<version>-windows.zip  (portable: unzip, run Yoga2.exe)
#   - Yoga2-<version>-windows.msix (unsigned, for Microsoft Store upload; the Store signs it)
# The AI runs natively through Google's LiteRT-LM C library (litert-lm.dll); no model inside.
# Needs the .NET 8 SDK (dotnet on PATH, or in ~/.dotnet: https://dot.net/v1/dotnet-install.sh
# --channel 8.0); .NET builds Windows apps on other systems (EnableWindowsTargeting).
# makeappx only runs on Windows, so windows/msix_pack.py packs the MSIX and checks every block.
# The self-test needs Windows (GitHub Actions: .github/workflows/windows.yml).
#   windows/package.sh [out folder, default windows/out]
set -e
cd "$(dirname "$0")/.."
command -v dotnet >/dev/null || PATH="$HOME/.dotnet:$PATH"
command -v dotnet >/dev/null || { echo "no dotnet: install the .NET 8 SDK (see the top of this file)" >&2; exit 1; }
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
# A fresh output folder named for this build (never an existing one).
OUT="${1:-windows/out}/v$VERSION"
rm -rf "$OUT"; mkdir -p "$OUT"
APP="$OUT/Yoga2"
npm run build >/dev/null
dotnet publish windows/Yoga2/Yoga2.csproj -c Release -o "$APP" -p:Version="$VERSION" -v quiet -nologo
cp -R dist "$APP/web"; rm -rf "$APP/web/vendor/litert-lm/wasm"   # the web's AI (123 MB): the app's AI is native, the page never loads this here
cp -R windows/licenses "$APP/licenses"   # .NET and WebView2 (#2435); the rest is in web/licenses

# LiteRT-LM C library (Apache-2.0), the same v0.20.1 as the other apps; checksum checked.
LRT=.cache/litertlm/0.20.1; ZIP_LRT="$LRT/litert_lm_c_api-1.1.0.zip"
mkdir -p "$LRT"
[ -f "$ZIP_LRT" ] || curl -sSfL -o "$ZIP_LRT" https://github.com/google-ai-edge/LiteRT-LM/releases/download/v0.20.1/litert_lm_c_api-1.1.0.zip
echo "0868ebc7862bd75dba0199458b03f6cf8daeffb64024ecaef29c763ab1a5157d  $ZIP_LRT" | shasum -a 256 -c - >/dev/null \
  || { rm -f "$ZIP_LRT"; echo "litert_lm_c_api checksum mismatch" >&2; exit 1; }
unzip -q -o -j "$ZIP_LRT" "lib/windows_x86_64/bin/litert-lm.dll" -d "$APP"

ZIP="$OUT/Yoga2-$VERSION-windows.zip"
(cd "$OUT" && zip -qrD -X "Yoga2-$VERSION-windows.zip" Yoga2)

# MSIX for the Microsoft Store.
LAYOUT="$OUT/msix"; cp -R "$APP" "$LAYOUT"
mkdir -p "$LAYOUT/Assets"; cp windows/msix/Assets/* "$LAYOUT/Assets/"
MSIX_VERSION=$(echo "$VERSION" | awk -F. '{print $1"."$2"."$3".0"}')
sed "s/VERSION/$MSIX_VERSION/" windows/msix/AppxManifest.xml > "$LAYOUT/AppxManifest.xml"
MSIX="$OUT/Yoga2-$VERSION-windows.msix"
python3 windows/msix_pack.py "$LAYOUT" "$MSIX"
python3 windows/msix_pack.py --verify "$MSIX"
ls -l "$ZIP" "$MSIX" | awk '{print $5, $NF}'
