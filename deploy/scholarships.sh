#!/usr/bin/env bash
# Load scholarship research into the live app and re-rank it, from a Claude Code session.
#   ./deploy/scholarships.sh load <file.json>...   validate + upsert into every family's list (dry run first)
#   ./deploy/scholarships.sh match                 re-rank each family's open scholarships against its student (Claude Haiku 5.5)
#   ./deploy/scholarships.sh checks <household-id> <file.json>...   deadline checks + "check before applying" lists for one family (dry run first)
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=do02
case "${1:-}" in
  load)
    shift; [ $# -gt 0 ] || { echo "no files" >&2; exit 2; }
    npx tsx scripts/scholarships-to-sql.ts --dry-run all "$@" | ssh "$HOST" 'cd / && sudo -u postgres psql -d collegechoice -q -v ON_ERROR_STOP=1' >/dev/null
    npx tsx scripts/scholarships-to-sql.ts all "$@" 2>/dev/null | ssh "$HOST" 'cd / && sudo -u postgres psql -d collegechoice -q -v ON_ERROR_STOP=1' ;;
  checks)
    shift; [ $# -gt 1 ] || { echo "usage: checks <household-id> <file.json>..." >&2; exit 2; }
    npx tsx scripts/scholarship-checks-to-sql.ts --dry-run "$@" | ssh "$HOST" 'cd / && sudo -u postgres psql -d collegechoice -q -v ON_ERROR_STOP=1' >/dev/null
    npx tsx scripts/scholarship-checks-to-sql.ts "$@" 2>/dev/null | ssh "$HOST" 'cd / && sudo -u postgres psql -d collegechoice -q -v ON_ERROR_STOP=1' ;;
  match)
    ssh "$HOST" bash -s <<'EOF'
T=$(sudo sed -n 's/^INTERNAL_TOKEN=//p' /etc/college-choice/env)
for H in $(cd / && sudo -u postgres psql -d collegechoice -At -c 'select id from households order by created_at'); do
  printf '%s ' "$H"
  curl -sS -X POST -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d "{\"householdId\":\"$H\"}" http://127.0.0.1:8097/api/internal/scholarships/match
  echo
done
EOF
    ;;
  *) sed -n '2,5p' "$0"; exit 2 ;;
esac
