#!/bin/bash
# Composes today's job digest as an email in Mail.app and opens the file locally.
# Edit RECIPIENT below to change where it sends.

set -euo pipefail

RECIPIENT="you@example.com"   # ← EDIT: where the daily digest email goes
DIGEST_DIR="$HOME/JobHunt/postings"
TODAY=$(date +%Y-%m-%d)
DIGEST_FILE="$DIGEST_DIR/$TODAY.md"

if [ ! -f "$DIGEST_FILE" ]; then
  osascript -e "display notification \"No digest at $DIGEST_FILE — run job-researcher first.\" with title \"Job Hunt — missing digest\""
  exit 1
fi

# Open the digest locally in the default markdown viewer
open "$DIGEST_FILE"

# Compose an email in Mail.app pre-populated with the digest body. User reviews + clicks Send.
SUBJECT="Job Hunt — daily digest $TODAY"
BODY=$(cat "$DIGEST_FILE")

osascript <<APPLESCRIPT
tell application "Mail"
  set newMessage to make new outgoing message with properties {subject:"$SUBJECT", content:(do shell script "cat \"$DIGEST_FILE\""), visible:true}
  tell newMessage
    make new to recipient at end of to recipients with properties {address:"$RECIPIENT"}
  end tell
  activate
end tell
APPLESCRIPT

osascript -e "display notification \"Digest opened + email drafted in Mail. Review & send.\" with title \"Job Hunt — $TODAY ready\""
