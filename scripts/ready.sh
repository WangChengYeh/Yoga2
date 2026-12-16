#!/bin/sh
# sh scripts/ready.sh          What this computer still needs for adding a building (src/buildings/README.md)
# sh scripts/ready.sh coach    the same for making a coach (coaches/README.md): says what is missing and the command
# sh scripts/ready.sh animal   the same for a coach made from a pet's photo: Blender alone is enough
# that installs each. It installs nothing: the AI shows the list to the person, asks, and installs after a yes. A plain
# shell script, because Node may be one of the things missing.
missing=0; later=0; for=${1:-building}; animal=; [ "$for" = animal ] && animal=yes && for=coach
case "$(uname -s)" in
  Darwin) os=mac ;;
  MINGW*|MSYS*|CYGWIN*) os=windows ;;
  *) os=linux ;;
esac
have() { command -v "$1" >/dev/null 2>&1; }
ok() { echo "  ok       $1"; }
need() { missing=$((missing + 1)); echo "  MISSING  $1"; echo "           install: $2"; }
send() { later=$((later + 1)); echo "  LATER    $1"; echo "           $2"; }
pick() { case $os in mac) echo "$1" ;; windows) echo "$2" ;; *) echo "$3" ;; esac; }

if [ $os = mac ] && ! have brew; then mac_note=1; fi

major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$major" -ge 22 ] 2>/dev/null; then ok "Node.js $(node -v)"
else need "Node.js 22 or newer (runs the tools)$([ "$major" != 0 ] && echo "; here is $(node -v)")" "$(pick 'brew install node' 'winget install -e --id OpenJS.NodeJS.LTS' 'https://nodejs.org/en/download (the one in apt is often too old)')"; fi

if have git; then ok "Git"; else need "Git (keeps the changes)" "$(pick 'brew install git' 'winget install -e --id Git.Git' 'sudo apt install git')"; fi

chrome=${CHROMIUM_BIN:-}
for p in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "$HOME/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  "${PROGRAMFILES:-/none}/Google/Chrome/Application/chrome.exe" "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" "${LOCALAPPDATA:-/none}/Google/Chrome/Application/chrome.exe"; do
  [ -z "$chrome" ] && [ -e "$p" ] && chrome=$p
done
for c in google-chrome google-chrome-stable chromium chromium-browser; do [ -z "$chrome" ] && have $c && chrome=$c; done
if [ -n "$chrome" ]; then ok "Google Chrome"; else need "Google Chrome (takes the pictures)" "$(pick 'brew install --cask google-chrome' 'winget install -e --id Google.Chrome' 'https://www.google.com/chrome/ or: sudo apt install chromium')"; fi

if [ "$for" = coach ]; then
  blender=${COACH_BLENDER:-}
  for p in "/Applications/Blender.app/Contents/MacOS/Blender" "$HOME/Applications/Blender.app/Contents/MacOS/Blender" "${PROGRAMFILES:-/none}/Blender Foundation/"*/blender.exe; do
    [ -z "$blender" ] && [ -e "$p" ] && blender=$p
  done
  [ -z "$blender" ] && have blender && blender=blender
  if [ -z "$blender" ]; then
    need "Blender 4.2 or newer (builds the body), about 350 MB" "$(pick 'brew install --cask blender' 'winget install -e --id BlenderFoundation.Blender' 'sudo snap install blender --classic')"
    [ -n "$animal" ] || need "MPFB, MakeHuman for Blender (after Blender)" "run this again when Blender is there; it tells the command"
  else
    ok "Blender"
    if [ -n "$animal" ]; then :; elif "$blender" -b --factory-startup --python-expr "import addon_utils; print('MPFB_' + ('YES' if any(m.__name__.split('.')[-1] == 'mpfb' for m in addon_utils.modules(refresh=True)) else 'NO'))" 2>/dev/null | grep -q MPFB_YES; then ok "MPFB (MakeHuman for Blender)"
    else need "MPFB, MakeHuman for Blender (the body itself)" "\"$blender\" --online-mode --command extension install -s -e mpfb"; fi
  fi
  if [ -n "$animal" ]; then :; elif [ -d "${COACH_ASSETS:-$HOME/.yoga2/makehuman}/hair" ]; then ok "MakeHuman's hair, clothes and skins"; else need "MakeHuman's hair, clothes and skins, 281 MB" "npm run coach-assets"; fi
elif have ffmpeg; then ok "ffmpeg"; else need "ffmpeg (makes the music)" "$(pick 'brew install ffmpeg' 'winget install -e --id Gyan.FFmpeg' 'sudo apt install ffmpeg')"; fi

# Only for sending it at the end. A coach stays with the person: nothing is sent.
if [ "$for" = coach ]; then :; elif have gh; then
  if gh auth status >/dev/null 2>&1; then ok "GitHub CLI, signed in"; else send "sign in to GitHub: the person does it" "gh auth login --web"; fi
else send "GitHub CLI (sends the finished building), then the person signs in: gh auth login --web" "install: $(pick 'brew install gh' 'winget install -e --id GitHub.cli' 'https://github.com/cli/cli/blob/trunk/docs/install_linux.md')"; fi
if [ "$for" != coach ] && have git && { [ -z "$(git config user.name)" ] || [ -z "$(git config user.email)" ]; }; then send "the name and e-mail Git writes on the work, which everyone can see: ask the person" "git config user.name '...'; git config user.email '...'   (GitHub's private one: https://github.com/settings/emails)"; fi

[ "${mac_note:-}" ] && [ $((missing + later)) -gt 0 ] && echo "  NOTE     no Homebrew (brew) on this Mac. It asks for the Mac's password, so the person runs the one line on https://brew.sh in a terminal."
[ $os = windows ] && [ $missing -gt 0 ] && echo "  NOTE     after winget, open a new terminal (or restart the AI) so that the new tools are found."
echo
if [ $missing -gt 0 ]; then echo "$missing to install before building. Ask the person first."; exit 1; fi
if [ $later -gt 0 ]; then echo "Ready to build. $later more only when it is time to send it."; else echo "Ready."; fi
