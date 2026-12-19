#!/usr/bin/env bash
# Read special-circumstances packets (parents' aid-appeal case) from a Claude Code session, until
# APPEAL_AUTO=1 lets the app read them through the API. Talks to the app's server-local
# /api/internal/appeal endpoints over ssh; INTERNAL_TOKEN is read on the server and never leaves it.
# The packet is sensitive (health, income): keep downloaded files in the session's scratchpad and
# delete them when done.
#   ./deploy/appeal.sh pending                         packets waiting for a read, with each family's colleges and scholarships (JSON)
#   ./deploy/appeal.sh file <file-id> <out-file>       download one packet file to read it
#   ./deploy/appeal.sh apply <household-id> <plan.json>  store the plan (AppealPlanSchema, src/lib/appeal-schema.ts)
#   ./deploy/appeal.sh case-pending                    families waiting for their case: story, answers, files, colleges, the catalog (JSON)
#   ./deploy/appeal.sh case-apply <household-id> <case.json>  store the case (AppealCaseSchema, src/lib/appeal-case-schema.ts)
#   ./deploy/appeal.sh letter-pending                  families waiting for their letter: the case, the story behind it, who is writing (JSON)
#   ./deploy/appeal.sh letter-apply <household-id> <letter.json>  store the letter (AppealLetterSchema, src/lib/appeal-letter-schema.ts)
set -euo pipefail
HOST=do02
remote() { # remote <curl args...>: curl the app on the server with the internal token
  ssh "$HOST" "T=\$(sudo sed -n 's/^INTERNAL_TOKEN=//p' /etc/college-choice/env); curl -sS -H \"Authorization: Bearer \$T\" $*"
}
case "${1:-}" in
  pending)
    remote "http://127.0.0.1:8097/api/internal/appeal" ;;
  file)
    id=${2:?file id}; out=${3:?output file}
    [[ "$id" =~ ^[0-9a-f-]{36}$ ]] || { echo "bad id" >&2; exit 1; }
    remote "-f http://127.0.0.1:8097/api/internal/appeal/files/$id" > "$out"
    echo "saved $out ($(wc -c < "$out" | tr -d ' ') bytes)" ;;
  apply)
    hh=${2:?household id}; file=${3:?plan json}
    [[ "$hh" =~ ^[A-Za-z0-9-]{1,64}$ ]] || { echo "bad household id" >&2; exit 1; }
    python3 -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1]))))' "$file" |
      remote "-X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/appeal/$hh"
    echo ;;
  case-pending)
    remote "http://127.0.0.1:8097/api/internal/appeal/case" ;;
  case-apply)
    hh=${2:?household id}; file=${3:?case json}
    [[ "$hh" =~ ^[A-Za-z0-9-]{1,64}$ ]] || { echo "bad household id" >&2; exit 1; }
    python3 -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1]))))' "$file" |
      remote "-X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/appeal/case/$hh"
    echo ;;
  letter-pending)
    remote "http://127.0.0.1:8097/api/internal/appeal/letter" ;;
  letter-apply)
    hh=${2:?household id}; file=${3:?letter json}
    [[ "$hh" =~ ^[A-Za-z0-9-]{1,64}$ ]] || { echo "bad household id" >&2; exit 1; }
    python3 -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1]))))' "$file" |
      remote "-X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/appeal/letter/$hh"
    echo ;;
  *) sed -n '2,13p' "$0"; exit 2 ;;
esac
