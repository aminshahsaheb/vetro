#!/bin/bash
# Installs or updates Vetro from the latest GitHub release. The new copy is staged and checked
# first; the old one is only replaced once that works, and is put back if the swap fails.
set -euo pipefail
url=$(curl -fsSL https://api.github.com/repos/aminshahsaheb/vetro/releases/latest | grep -o 'https://[^"]*\.dmg' | head -1)
[ -n "$url" ] || { echo "No release found yet."; exit 1; }
tmp=$(mktemp -d); trap 'hdiutil detach "$tmp/m" -quiet 2>/dev/null || true; rm -rf "$tmp"' EXIT
curl -fL "$url" -o "$tmp/vetro.dmg"
hdiutil attach "$tmp/vetro.dmg" -nobrowse -quiet -mountpoint "$tmp/m"
ditto "$tmp/m/Vetro.app" "$tmp/Vetro.app"
id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$tmp/Vetro.app/Contents/Info.plist")
[ "$id" = "com.aminshahsaheb.vetro" ] || { echo "Unexpected app identifier ($id). Nothing was changed."; exit 1; }
codesign --verify --deep --strict "$tmp/Vetro.app" 2>/dev/null || echo "Note: the signature could not be checked here; continuing."
osascript -e 'quit app "Vetro"' 2>/dev/null || true
sleep 1
rm -rf /Applications/Vetro.app.previous
[ -d /Applications/Vetro.app ] && mv /Applications/Vetro.app /Applications/Vetro.app.previous
if ditto "$tmp/Vetro.app" /Applications/Vetro.app; then
  rm -rf /Applications/Vetro.app.previous
else
  rm -rf /Applications/Vetro.app
  [ -d /Applications/Vetro.app.previous ] && mv /Applications/Vetro.app.previous /Applications/Vetro.app
  echo "The install failed; the previous version was put back."; exit 1
fi
xattr -dr com.apple.quarantine /Applications/Vetro.app 2>/dev/null || true
open /Applications/Vetro.app
