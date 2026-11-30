#!/bin/bash
# Daily run - schedule this via launchd (macOS) or cron at your chosen time.
# 1. Runs the researcher in non-interactive Claude Code mode to refresh today's digest.
# 2. Calls send-digest.sh to open the digest locally.
#
# Paths are derived from this script's own location, so the project can live
# anywhere, not just ~/JobHunt. Override the claude binary with JOBHUNT_CLAUDE_BIN.

set -euo pipefail

# Project root = the parent of this scripts/ folder, resolved however it was called.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JOBHUNT="$(cd "$SCRIPT_DIR/.." && pwd)"

# Resolve the claude CLI: explicit override, then PATH, then common installs.
if [ -n "${JOBHUNT_CLAUDE_BIN:-}" ]; then
  CLAUDE="$JOBHUNT_CLAUDE_BIN"
elif command -v claude >/dev/null 2>&1; then
  CLAUDE="$(command -v claude)"
elif [ -x "$HOME/.local/bin/claude" ]; then
  CLAUDE="$HOME/.local/bin/claude"
elif [ -x "$HOME/.claude/local/claude" ]; then
  CLAUDE="$HOME/.claude/local/claude"
elif [ -x "/opt/homebrew/bin/claude" ]; then
  CLAUDE="/opt/homebrew/bin/claude"
elif [ -x "/usr/local/bin/claude" ]; then
  CLAUDE="/usr/local/bin/claude"
else
  echo "claude CLI not found. Install Claude Code or set JOBHUNT_CLAUDE_BIN." >&2
  exit 1
fi

LOG="$JOBHUNT/scripts/daily-run.log"
TODAY="$(date +%Y-%m-%d)"

cd "$JOBHUNT"

echo "=== $(date '+%Y-%m-%d %H:%M:%S %Z') daily-run start ===" >> "$LOG"

# Run the researcher non-interactively. The hunt-profile + agent definition handle
# the rest. `< /dev/null` stops Claude Code waiting on stdin (it isn't being piped
# anything). Tool permissions come from .claude/settings.json (committed), which
# applies because this folder is trusted.
"$CLAUDE" -p "Run the job-researcher subagent to find today's graduate recruitment opportunities per the hunt profile and write the digest to postings/$TODAY.md. Read $JOBHUNT/config/hunt-profile.md and $JOBHUNT/.claude/agents/job-researcher.md to understand the rules. Don't ask me anything, just run it." \
  < /dev/null \
  >> "$LOG" 2>&1 || echo "claude -p exited non-zero, see log" >> "$LOG"

# Open the digest locally.
"$SCRIPT_DIR/send-digest.sh" >> "$LOG" 2>&1 || echo "send-digest.sh exited non-zero, see log" >> "$LOG"

echo "=== $(date '+%Y-%m-%d %H:%M:%S %Z') daily-run end ===" >> "$LOG"
