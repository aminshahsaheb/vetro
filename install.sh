#!/bin/bash
# Installs or updates Vetro from the latest GitHub release.
set -euo pipefail
url=$(curl -fsSL https://api.github.com/repos/aminshahsaheb/vetro/releases/latest | grep -o 'https://[^"]*\.dmg' | head -1)
[ -n "$url" ] || { echo "No release found yet."; exit 1; }
tmp=$(mktemp -d); trap 'hdiutil detach "$tmp/m" -quiet 2>/dev/null || true; rm -rf "$tmp"' EXIT
curl -fL "$url" -o "$tmp/vetro.dmg"
hdiutil attach "$tmp/vetro.dmg" -nobrowse -quiet -mountpoint "$tmp/m"
osascript -e 'quit app "Vetro"' 2>/dev/null || true
rm -rf /Applications/Vetro.app; cp -R "$tmp/m/Vetro.app" /Applications/
xattr -cr /Applications/Vetro.app; open /Applications/Vetro.app
