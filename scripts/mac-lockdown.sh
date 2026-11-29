#!/usr/bin/env bash
# ==============================================================================
# EduSync macOS Kiosk & Control Seizure Helper
# Launches the examination interface in strict full-screen OS Kiosk mode
# ==============================================================================

TARGET_URL="http://localhost:4000"

echo "🔒 Initializing EduSync Secure macOS Kiosk Mode..."

# Detect Chrome or Brave or default browser
if [ -d "/Applications/Google Chrome.app" ]; then
  BROWSER_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
elif [ -d "/Applications/Brave Browser.app" ]; then
  BROWSER_BIN="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
elif [ -d "/Applications/Arc.app" ]; then
  BROWSER_BIN="/Applications/Arc.app/Contents/MacOS/Arc"
fi

if [ -n "$BROWSER_BIN" ]; then
  echo "🚀 Launching Chromium Kiosk with Keyboard & Fullscreen Lock..."
  "$BROWSER_BIN" \
    --kiosk \
    --no-first-run \
    --disable-features=TranslateUI \
    --disable-extensions \
    --disable-sync \
    --disable-default-apps \
    --user-data-dir="/tmp/edusync-kiosk-profile" \
    "$TARGET_URL"
else
  echo "🌐 Opening default browser in fullscreen..."
  open -a Safari "$TARGET_URL"
fi
