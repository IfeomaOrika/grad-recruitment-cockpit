#!/bin/bash
# Daily job hunt run — schedule this via launchd (macOS) or cron at your chosen time.
# 1. Runs job-researcher in non-interactive Claude Code mode to refresh today's digest.
# 2. Calls send-digest.sh to open the digest locally and draft an email.

set -euo pipefail

CLAUDE="/opt/homebrew/bin/claude"
JOBHUNT="$HOME/JobHunt"
LOG="$JOBHUNT/scripts/daily-run.log"

cd "$JOBHUNT"

echo "=== $(date '+%Y-%m-%d %H:%M:%S %Z') daily-run start ===" >> "$LOG"

# Run the researcher non-interactively. The hunt-profile + agent definition handle the rest.
"$CLAUDE" -p "Run the job-researcher subagent to scrape today's job listings per the hunt profile and write a 5–10-role digest to postings/$(date +%Y-%m-%d).md. Read ~/JobHunt/config/hunt-profile.md and ~/JobHunt/.claude/agents/job-researcher.md to understand the rules. Don't ask me anything — just run it." \
  >> "$LOG" 2>&1 || echo "claude -p exited non-zero — see log" >> "$LOG"

# Open + email the digest
"$JOBHUNT/scripts/send-digest.sh" >> "$LOG" 2>&1 || echo "send-digest.sh exited non-zero — see log" >> "$LOG"

echo "=== $(date '+%Y-%m-%d %H:%M:%S %Z') daily-run end ===" >> "$LOG"
