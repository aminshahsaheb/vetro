# Imports Vetro's fixed self-signed identity, so every build has the same designated
# requirement and macOS keeps the Accessibility permission across updates.
tmp="${RUNNER_TEMP:-/tmp}"; kc="$tmp/vetro.keychain-db"; pw="$(uuidgen)"
echo "$SIGNING_CERT_P12" | base64 --decode > "$tmp/vetro.p12"
security create-keychain -p "$pw" "$kc"
security set-keychain-settings -lut 21600 "$kc"
security unlock-keychain -p "$pw" "$kc"
security import "$tmp/vetro.p12" -k "$kc" -P "$SIGNING_CERT_PASSWORD" -T /usr/bin/codesign -T /usr/bin/security
security set-key-partition-list -S apple-tool:,apple: -s -k "$pw" "$kc" > /dev/null
security list-keychains -d user -s "$kc" $(security list-keychains -d user | tr -d '"')
security find-certificate -c "Vetro Signing" -p "$kc" > "$tmp/vetro.pem"
sudo security add-trusted-cert -d -r trustRoot -p codeSign -k /Library/Keychains/System.keychain "$tmp/vetro.pem"
export APPLE_SIGNING_IDENTITY="Vetro Signing"
