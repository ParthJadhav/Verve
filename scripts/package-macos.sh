#!/usr/bin/env bash
# Builds a Developer ID signed, notarized and stapled release DMG.
# Unsigned or ad-hoc signed bundles are reported as "damaged" by Gatekeeper
# once downloaded, so this refuses to produce a DMG without signing inputs.
#
# Usage: scripts/package-macos.sh <aarch64|x86_64>
# Requires:
#   APPLE_SIGNING_IDENTITY  e.g. "Developer ID Application: Name (TEAMID)"
#   NOTARYTOOL_PROFILE      keychain profile from `xcrun notarytool store-credentials`
set -euo pipefail

arch="${1:?usage: $0 <aarch64|x86_64>}"
: "${APPLE_SIGNING_IDENTITY:?set APPLE_SIGNING_IDENTITY to a Developer ID Application identity}"
: "${NOTARYTOOL_PROFILE:?set NOTARYTOOL_PROFILE to a notarytool keychain profile}"

cd "$(dirname "$0")/.."
target="${arch}-apple-darwin"
bundle="src-tauri/target/${target}/release/bundle"
app="${bundle}/macos/verve.app"
dmg="src-tauri/target/verve_${arch}.dmg"

# Tauri signs the bundle with the hardened runtime when APPLE_SIGNING_IDENTITY is set.
yarn tauri build --target "$target"
codesign --verify --deep --strict --verbose=2 "$app"
# Without this, macOS blocks "Launch at login" in a hardened app.
codesign --display --entitlements - --xml "$app" 2>/dev/null |
  grep 'com.apple.security.automation.apple-events' >/dev/null ||
  { echo "Missing the Apple Events entitlement" >&2; exit 1; }

rm -f "$dmg" "${bundle}/verve_${arch}.dmg"
create-dmg --volname Verve --volicon './src-tauri/icons/icon.icns' \
  --background './src/dmg-background.png' --window-pos 200 120 --window-size 653 380 \
  --icon-size 115 --icon 'verve.app' 180 189 --hide-extension 'Verve.app' \
  --app-drop-link 460 185 \
  --codesign "$APPLE_SIGNING_IDENTITY" --notarize "$NOTARYTOOL_PROFILE" \
  "${bundle}/verve_${arch}.dmg" "$app"
mv "${bundle}/verve_${arch}.dmg" "$dmg"

xcrun stapler validate "$dmg"
spctl --assess --type open --context context:primary-signature --verbose=2 "$dmg"
