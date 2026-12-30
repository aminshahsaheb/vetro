#!/bin/bash
# Builds the universal app and publishes it, with the update feed, as a GitHub release.
set -euo pipefail
# A fixed signing identity keeps the Accessibility permission across updates.
if [ -n "${SIGNING_CERT_P12:-}" ]; then source scripts/ci-signing.sh; fi
version=$(node -p "require('./src-tauri/tauri.conf.json').version")
npm run tauri -- build --target universal-apple-darwin
out=src-tauri/target/universal-apple-darwin/release/bundle
app=$(ls -d "$out"/macos/*.app)
codesign --verify --deep --strict "$app"
echo "::notice title=requirement::$(codesign -dr - "$app" 2>&1 | tr "\n" " ")"
assets=("$out"/dmg/*.dmg)
for app in "$out"/macos/*.app.tar.gz; do
  [ -f "$app.sig" ] || continue
  node -e '
    const [version, signature, url] = process.argv.slice(1), p = { signature, url }
    console.log(JSON.stringify({ version, pub_date: new Date().toISOString(),
      platforms: { "darwin-aarch64": p, "darwin-x86_64": p } }, null, 2))' \
    "$version" "$(cat "$app.sig")" \
    "https://github.com/$GITHUB_REPOSITORY/releases/download/v$version/$(basename "$app")" > latest.json
  assets+=("$app" "$app.sig" latest.json)
done
# The newest section of the changelog leads the release notes.
changes=$(awk '/^## /{n++} n==1' CHANGELOG.md)
cat > notes.md <<NOTES
$changes

**Install or update** (Terminal):
\`\`\`
curl -fsSL https://raw.githubusercontent.com/$GITHUB_REPOSITORY/main/install.sh | bash
\`\`\`
Then allow Vetro in System Settings → Privacy & Security → Accessibility.

A universal build for Apple silicon and Intel, macOS 13 or later. Signed with Vetro's own certificate, not notarised by Apple, so macOS asks you once to allow it.
Original idea and app: [Brink](https://github.com/MuhammadaliMS/brink) by @MuhammadaliMS (GPL-3.0).
NOTES
gh release view "v$version" >/dev/null 2>&1 ||
  gh release create "v$version" --target "$GITHUB_SHA" --title "Vetro v$version" --notes-file notes.md
gh release upload "v$version" "${assets[@]}" --clobber
