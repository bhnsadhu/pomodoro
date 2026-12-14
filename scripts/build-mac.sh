#!/bin/bash
set -euo pipefail

POMODORO_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$POMODORO_ROOT"

if [[ "$(uname -s)" != "Darwin" ]]; then
  printf '%s\n' 'Building the macOS app requires macOS and Xcode command-line tools.' >&2
  exit 1
fi
if [[ ! -d node_modules/sharp ]]; then
  printf '%s\n' 'Run npm ci first to install the local icon renderer.' >&2
  exit 1
fi

POMODORO_VERSION="$(node -p "JSON.parse(require('fs').readFileSync('package.json', 'utf8')).version")"
POMODORO_RELEASE="$POMODORO_ROOT/release"
POMODORO_APP="$POMODORO_RELEASE/Pomodoro.app"
POMODORO_ICONS="$(mktemp -d "${TMPDIR:-/tmp}/pomodoro-icons.XXXXXX")"
trap 'rm -rf "$POMODORO_ICONS"' EXIT

swift build --package-path native --configuration release
POMODORO_BIN="$(swift build --package-path native --configuration release --show-bin-path)/Pomodoro"

mkdir -p "$POMODORO_RELEASE"
rm -rf "$POMODORO_APP"
mkdir -p "$POMODORO_APP/Contents/MacOS" "$POMODORO_APP/Contents/Resources" "$POMODORO_ICONS/AppIcon.iconset"
cp "$POMODORO_BIN" "$POMODORO_APP/Contents/MacOS/Pomodoro"
chmod 755 "$POMODORO_APP/Contents/MacOS/Pomodoro"

node --input-type=module - "$POMODORO_ICONS/AppIcon.iconset" <<'NODE'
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

iconutil --convert icns "$POMODORO_ICONS/AppIcon.iconset" --output "$POMODORO_APP/Contents/Resources/AppIcon.icns"

cat > "$POMODORO_APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleDisplayName</key><string>Pomodoro</string>
  <key>CFBundleExecutable</key><string>Pomodoro</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleIdentifier</key><string>com.bhanusadhu.pomo</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Pomodoro</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$POMODORO_VERSION</string>
  <key>CFBundleVersion</key><string>$POMODORO_VERSION</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>NSSupportsAutomaticGraphicsSwitching</key><true/>
</dict>
</plist>
PLIST

plutil -lint "$POMODORO_APP/Contents/Info.plist"
codesign --force --sign - --timestamp=none "$POMODORO_APP"
codesign --verify --strict --verbose=2 "$POMODORO_APP"
rm -f "$POMODORO_RELEASE/pomodoro-macos.zip"
ditto -c -k --sequesterRsrc --keepParent "$POMODORO_APP" "$POMODORO_RELEASE/pomodoro-macos.zip"
cp docs/INSTALL.md "$POMODORO_RELEASE/INSTALL-macOS.md"

printf '\n%s\n' "Built: $POMODORO_APP" "Archive: $POMODORO_RELEASE/pomodoro-macos.zip" 'The app has not been launched or added to login items.'
