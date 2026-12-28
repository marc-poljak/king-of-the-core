#!/usr/bin/env bash
# Prints the final text of an OpenCode session (read-only). Usage: scripts/answer.sh <session-id>
set -euo pipefail
[[ "${1:-}" =~ ^ses_[A-Za-z0-9]+$ ]] || { echo "usage: $0 <session-id>" >&2; exit 2; }
sqlite3 "file:$HOME/.local/share/opencode/opencode.db?mode=ro" \
  "select data from session_part where session_id='$1' and type='text' order by time_created, ordinal;" | jq -r .text
