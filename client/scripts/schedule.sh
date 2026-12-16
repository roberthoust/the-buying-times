#!/bin/bash
# Installs or removes the macOS schedule that runs the research queue.
#   npm run schedule:install   -> Mondays and Thursdays at 9:00 (your Mac's time)
#   npm run schedule:remove
# Uses launchd, which is built into macOS. If the Mac is asleep at 9:00,
# the run happens when it wakes. Log: ~/Library/Logs/buying-verdict-queue.log
set -euo pipefail

LABEL="com.buyingverdict.queue"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
CLIENT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$HOME/Library/Logs/buying-verdict-queue.log"
DOMAIN="gui/$(id -u)"

if [ "$(uname)" != "Darwin" ]; then
  echo "This schedule is for macOS only."
  exit 1
fi

if [ "${1:-}" = "remove" ]; then
  launchctl bootout "$DOMAIN" "$PLIST" 2>/dev/null || true
  if [ -f "$PLIST" ]; then mv "$PLIST" "$PLIST.removed"; fi
  echo "Schedule removed."
  exit 0
fi

NODE="$(command -v node)"
case "$CLIENT_DIR" in
  "$HOME/Desktop"*|"$HOME/Documents"*|"$HOME/Library/Mobile Documents"*)
    echo "Warning: this project is in Desktop, Documents or iCloud. macOS may block a"
    echo "background job from reading it. Moving the project to ~/Code avoids that."
    ;;
esac

mkdir -p "$HOME/Library/LaunchAgents" "$(dirname "$LOG")"
cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>scripts/runQueue.js</string>
  </array>
  <key>WorkingDirectory</key><string>$CLIENT_DIR</string>
  <key>StartCalendarInterval</key>
  <array>
    <dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>
    <dict><key>Weekday</key><integer>4</integer><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>
  </array>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST

launchctl bootout "$DOMAIN" "$PLIST" 2>/dev/null || true
launchctl bootstrap "$DOMAIN" "$PLIST"
echo "Schedule installed: Mondays and Thursdays at 9:00. Log: $LOG"
echo "To run it once now: launchctl kickstart $DOMAIN/$LABEL"
