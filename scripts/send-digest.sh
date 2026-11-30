#!/bin/bash
# Opens today's digest locally. The old version drafted an email in Mail.app via
# AppleScript, which only worked on macOS with Mail configured. You read the
# digest in the cockpit (the Today screen) instead, so this just opens the file
# and prints a notification. No mail dependency.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JOBHUNT="$(cd "$SCRIPT_DIR/.." && pwd)"
DIGEST_DIR="$JOBHUNT/postings"
TODAY="$(date +%Y-%m-%d)"
DIGEST_FILE="$DIGEST_DIR/$TODAY.md"

notify() {
  # Best-effort desktop notification, silent if the tool is absent.
  local title="$1" msg="$2"
  if command -v osascript >/dev/null 2>&1; then
    osascript -e "display notification \"$msg\" with title \"$title\"" || true
  elif command -v notify-send >/dev/null 2>&1; then
    notify-send "$title" "$msg" || true
  fi
  echo "$title - $msg"
}

if [ ! -f "$DIGEST_FILE" ]; then
  notify "Grad Hunt - missing digest" "No digest at $DIGEST_FILE. Run the researcher first."
  exit 1
fi

# Open the digest in the default viewer (macOS: open, Linux: xdg-open).
if command -v open >/dev/null 2>&1; then
  open "$DIGEST_FILE" || true
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$DIGEST_FILE" || true
fi

notify "Grad Hunt - $TODAY ready" "Today's digest is ready. Open the cockpit to review it."
