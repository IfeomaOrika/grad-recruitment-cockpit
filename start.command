#!/bin/bash
# macOS double-click launcher. Double-click this file in Finder to start the app.
# (If macOS blocks it the first time: right-click → Open → Open.)
DIR="$(cd "$(dirname "$0")" && pwd)"
exec "$DIR/start.sh"
