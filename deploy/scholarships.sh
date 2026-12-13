#!/usr/bin/env bash
# Load scholarship research into the live app and re-rank it, from a Claude Code session.
#   ./deploy/scholarships.sh load <file.json>...   validate + upsert into the (only) household (dry run first)
#   ./deploy/scholarships.sh match                 re-rank open scholarships against the profile (Claude Haiku 5.5)
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=do02
hh() { ssh "$HOST" "cd / && sudo -u postgres psql -d collegechoice -At -c 'select id from households order by created_at limit 1'"; }
case "${1:-}" in
  load)
    shift; [ $# -gt 0 ] || { echo "no files" >&2; exit 2; }
    H=$(hh)
    npx tsx scripts/scholarships-to-sql.ts --dry-run "$H" "$@" | ssh "$HOST" 'cd / && sudo -u postgres psql -d collegechoice -q -v ON_ERROR_STOP=1' >/dev/null
    npx tsx scripts/scholarships-to-sql.ts "$H" "$@" 2>/dev/null | ssh "$HOST" 'cd / && sudo -u postgres psql -d collegechoice -q -v ON_ERROR_STOP=1' ;;
  match)
    H=$(hh)
    ssh "$HOST" "T=\$(sudo sed -n 's/^INTERNAL_TOKEN=//p' /etc/college-choice/env); curl -sS -X POST -H \"Authorization: Bearer \$T\" -H 'Content-Type: application/json' -d '{\"householdId\":\"$H\"}' http://127.0.0.1:8097/api/internal/scholarships/match"
    echo ;;
  *) sed -n '2,4p' "$0"; exit 2 ;;
esac
