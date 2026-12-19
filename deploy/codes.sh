#!/usr/bin/env bash
# Invite codes that let a new family start its own workspace at keepyourkidneys.com/start.
#   ./deploy/codes.sh new "Maria's family" [uses] [days]   make a code (default 1 use, 30 days; days 0 = never expires)
#   ./deploy/codes.sh custom KIDNEYS2027 "note" [uses] [days]  make a code you choose (6+ letters/digits)
#   ./deploy/codes.sh list                                  every code: uses, expiry, the families it started
#   ./deploy/codes.sh revoke BEAN-7K4P                      end a code now
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=do02
api() { # api METHOD JSON
  local body
  body=$(printf %s "$2" | base64)
  ssh "$HOST" "T=\$(sudo sed -n 's/^INTERNAL_TOKEN=//p' /etc/college-choice/env); echo '$body' | base64 -d | curl -sS -X $1 -H \"Authorization: Bearer \$T\" -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/codes"
  echo
}
json() { node -e 'const [note,uses,days,code]=process.argv.slice(1);const o={note};if(uses)o.uses=+uses;if(days!==undefined&&days!=="")o.days=+days;if(code)o.code=code;console.log(JSON.stringify(o))' -- "$@"; }
case "${1:-}" in
  new) [ -n "${2:-}" ] || { echo 'usage: new "note" [uses] [days]' >&2; exit 2; }
    api POST "$(json "$2" "${3:-1}" "${4:-}")" ;;
  custom) [ -n "${2:-}" ] || { echo 'usage: custom CODE "note" [uses] [days]' >&2; exit 2; }
    api POST "$(json "${3:-}" "${4:-1}" "${5:-}" "$2")" ;;
  list)
    ssh "$HOST" "T=\$(sudo sed -n 's/^INTERNAL_TOKEN=//p' /etc/college-choice/env); curl -sS -H \"Authorization: Bearer \$T\" http://127.0.0.1:8097/api/internal/codes"
    echo ;;
  revoke) [ -n "${2:-}" ] || { echo "usage: revoke CODE" >&2; exit 2; }
    api POST "$(node -e 'console.log(JSON.stringify({revoke:process.argv[1]}))' -- "$2")" ;;
  *) sed -n '2,6p' "$0"; exit 2 ;;
esac
