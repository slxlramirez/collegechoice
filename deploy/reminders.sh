#!/usr/bin/env bash
# To-do reminder emails (src/lib/reminders.ts). The server sends them itself every afternoon; this
# shows what it would send, or sends today's now. Talks to the app's server-local
# /api/internal/reminders over ssh; INTERNAL_TOKEN is read on the server and never leaves it.
#   ./deploy/reminders.sh preview [YYYY-MM-DD]   who would get what today (or on that date); sends nothing
#   ./deploy/reminders.sh run                    send today's reminders now (each step still goes out once)
set -euo pipefail
HOST=do02
remote() { # remote <curl args...>: curl the app on the server with the internal token
  ssh "$HOST" "T=\$(sudo sed -n 's/^INTERNAL_TOKEN=//p' /etc/college-choice/env); curl -sS -H \"Authorization: Bearer \$T\" $*"
}
case "${1:-}" in
  preview)
    day=${2:-}
    [[ -z "$day" || "$day" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "date must be YYYY-MM-DD" >&2; exit 1; }
    remote "'http://127.0.0.1:8097/api/internal/reminders${day:+?date=$day}'"
    echo ;;
  run)
    remote "-X POST http://127.0.0.1:8097/api/internal/reminders"
    echo ;;
  *) sed -n '2,7p' "$0"; exit 2 ;;
esac
