#!/bin/bash
# One-tap launcher for the Job Hunt cockpit.
# Starts the local web app and opens it in your browser.
# Keep the window that runs this open while you use the app; close it to stop.

set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR/app"

# First-run dependency install (one-time, ~1–2 min)
if [ ! -d node_modules ]; then
  echo "First run: installing dependencies (one-time, please wait)..."
  npm install
fi

URL="http://localhost:3737"

# Pick the right "open a browser" command for this OS
open_browser() {
  if command -v open >/dev/null 2>&1; then open "$URL"          # macOS
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" # Linux
  fi
}

# Wait for the server to be up, then open the browser
(
  for _ in $(seq 1 60); do
    if curl -s -o /dev/null "$URL" 2>/dev/null; then open_browser; break; fi
    sleep 1
  done
) &

echo ""
echo "  Starting your Job Hunt cockpit at $URL"
echo "  Your browser will open automatically in a few seconds."
echo "  Keep this window OPEN while you use the app. Close it to stop."
echo ""

npm run dev
