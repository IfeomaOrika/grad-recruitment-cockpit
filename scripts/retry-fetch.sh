#!/bin/bash
# Usage: retry-fetch.sh <url> [maxattempts] [outfile]
# Writes the JSON of the first 200-status fetch (or last attempt) to outfile (default .tmp/last.json)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JOBHUNT="$(cd "$SCRIPT_DIR/.." && pwd)"
URL="$1"
MAX="${2:-6}"
OUTFILE="${3:-$JOBHUNT/.tmp/last.json}"
mkdir -p "$(dirname "$OUTFILE")"
for i in $(seq 1 "$MAX"); do
  OUT=$(node "$SCRIPT_DIR/fetch-rendered.mjs" "$URL" 2>&1)
  STATUS=$(printf '%s' "$OUT" | python3 -c "import sys,json
try:
  print(json.load(sys.stdin).get('status'))
except: print('ERR')" 2>/dev/null)
  if [ "$STATUS" = "200" ]; then
    printf '%s' "$OUT" > "$OUTFILE"
    echo "OK after $i attempt(s) -> $OUTFILE"
    exit 0
  fi
  sleep 2
done
printf '%s' "$OUT" > "$OUTFILE"
echo "FAILED after $MAX attempts (last status $STATUS) -> $OUTFILE"
exit 1
