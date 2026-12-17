#!/bin/bash
# Builds the universal app and publishes it, with the update feed, as a GitHub release.
set -euo pipefail
version=$(node -p "require('./src-tauri/tauri.conf.json').version")
npm run tauri -- build --target universal-apple-darwin
out=src-tauri/target/universal-apple-darwin/release/bundle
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
cat > notes.md <<NOTES
**Install or update** (Terminal):
\`\`\`
curl -fsSL https://raw.githubusercontent.com/$GITHUB_REPOSITORY/main/install.sh | bash
\`\`\`
Then allow Vetro in System Settings → Privacy & Security → Accessibility.

A universal build for Apple silicon and Intel, macOS 13 or later. Ad-hoc signed, not notarised by Apple.
Original idea and app: [Brink](https://github.com/MuhammadaliMS/brink) by @MuhammadaliMS (GPL-3.0).
NOTES
gh release view "v$version" >/dev/null 2>&1 ||
  gh release create "v$version" --target "$GITHUB_SHA" --title "Vetro v$version" --notes-file notes.md
gh release upload "v$version" "${assets[@]}" --clobber
