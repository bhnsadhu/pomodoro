#!/bin/bash
set -euo pipefail

POMO_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$POMO_ROOT"

if [[ "$(uname -s)" != "Darwin" ]]; then
  printf '%s\n' 'Building the macOS app requires macOS and Xcode command-line tools.' >&2
  exit 1
fi
if [[ ! -d node_modules/sharp ]]; then
  printf '%s\n' 'Run npm ci first to install the local icon renderer.' >&2
  exit 1
fi

POMO_VERSION="$(node -p "JSON.parse(require('fs').readFileSync('package.json', 'utf8')).version")"
POMO_RELEASE="$POMO_ROOT/release"
POMO_APP="$POMO_RELEASE/pomo.app"
POMO_ICONS="$(mktemp -d "${TMPDIR:-/tmp}/pomo-icons.XXXXXX")"
trap 'rm -rf "$POMO_ICONS"' EXIT

swift build --package-path native --configuration release
POMO_BIN="$(swift build --package-path native --configuration release --show-bin-path)/pomo"

mkdir -p "$POMO_RELEASE"
rm -rf "$POMO_APP"
mkdir -p "$POMO_APP/Contents/MacOS" "$POMO_APP/Contents/Resources" "$POMO_ICONS/AppIcon.iconset"
cp "$POMO_BIN" "$POMO_APP/Contents/MacOS/pomo"
chmod 755 "$POMO_APP/Contents/MacOS/pomo"

node --input-type=module - "$POMO_ICONS/AppIcon.iconset" <<'NODE'
import sharp from 'sharp';
import path from 'node:path';
const destination = process.argv[2];
for (const size of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2]) {
    const filename = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`;
    await sharp('public/icon.svg', { density: 768 })
      .resize(size * scale, size * scale)
      .png()
      .toFile(path.join(destination, filename));
  }
}
NODE

iconutil --convert icns "$POMO_ICONS/AppIcon.iconset" --output "$POMO_APP/Contents/Resources/AppIcon.icns"

cat > "$POMO_APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleDisplayName</key><string>pomo</string>
  <key>CFBundleExecutable</key><string>pomo</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleIdentifier</key><string>com.bhanusadhu.pomo</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>pomo</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$POMO_VERSION</string>
  <key>CFBundleVersion</key><string>$POMO_VERSION</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>NSSupportsAutomaticGraphicsSwitching</key><true/>
</dict>
</plist>
PLIST

plutil -lint "$POMO_APP/Contents/Info.plist"
codesign --force --sign - --timestamp=none "$POMO_APP"
codesign --verify --strict --verbose=2 "$POMO_APP"
rm -f "$POMO_RELEASE/pomo-macos.zip"
ditto -c -k --sequesterRsrc --keepParent "$POMO_APP" "$POMO_RELEASE/pomo-macos.zip"
cp docs/INSTALL.md "$POMO_RELEASE/INSTALL-macOS.md"

printf '\n%s\n' "Built: $POMO_APP" "Archive: $POMO_RELEASE/pomo-macos.zip" 'The app has not been launched or added to login items.'
