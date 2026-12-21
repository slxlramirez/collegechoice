#!/usr/bin/env bash
# Process the email intake from a Claude Code session (until the server has ANTHROPIC_API_KEY and
# reads emails itself). Talks to the app's server-local /api/internal/intake endpoints over ssh;
# INTERNAL_TOKEN is read on the server and never leaves it.
#   ./deploy/intake.sh pending                      waiting items + each household's schools/tasks (JSON)
#   ./deploy/intake.sh attachment <id> <out-file>   download one attachment (PDF/image) to read it
#   ./deploy/intake.sh apply <item-id> <actions.json>   carry out IntakeActions (src/lib/intake-schema.ts)
#   ./deploy/intake.sh amend <item-id> <actions.json>   fix a reading after review (adds to its changes, logged as review)
#   ./deploy/intake.sh ignore <item-id> "<reason>"  mark it as nothing to do
#   ./deploy/intake.sh preview <item-id>            what the API model (INTAKE_MODEL, Haiku) would do; applies nothing
#   ./deploy/intake.sh read <item-id>               read a failed item again through the API (the sender gets the reply)
#   ./deploy/intake.sh recent                       the last 20 read items with what was applied, to review the reader
#   ./deploy/intake.sh lesson "<rule>" [household]  teach the reader (all families, or one household id)
set -euo pipefail
HOST=do02
remote() { # remote <curl args...>: curl the app on the server with the internal token
  ssh "$HOST" "T=\$(sudo sed -n 's/^INTERNAL_TOKEN=//p' /etc/college-choice/env); curl -sS -H \"Authorization: Bearer \$T\" $*"
}
case "${1:-}" in
  pending)
    remote "http://127.0.0.1:8097/api/internal/intake" ;;
  attachment)
    id=${2:?attachment id}; out=${3:?output file}
    [[ "$id" =~ ^[0-9a-f-]{36}$ ]] || { echo "bad id" >&2; exit 1; }
    remote "-f http://127.0.0.1:8097/api/internal/intake/attachments/$id" > "$out"
    echo "saved $out ($(wc -c < "$out" | tr -d ' ') bytes)" ;;
  apply|amend)
    op=$1; id=${2:?item id}; file=${3:?actions json}
    [[ "$id" =~ ^[0-9a-f-]{36}$ ]] || { echo "bad id" >&2; exit 1; }
    python3 -c 'import json,sys; print(json.dumps({"op":sys.argv[2],"actions":json.load(open(sys.argv[1]))}))' "$file" "$op" |
      remote "-X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/intake/$id"
    echo ;;
  ignore)
    id=${2:?item id}; reason=${3:-Nothing in it to update.}
    [[ "$id" =~ ^[0-9a-f-]{36}$ ]] || { echo "bad id" >&2; exit 1; }
    python3 -c 'import json,sys; print(json.dumps({"op":"ignore","reason":sys.argv[1]}))' "$reason" |
      remote "-X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/intake/$id"
    echo ;;
  recent)
    remote "'http://127.0.0.1:8097/api/internal/intake?view=recent'" ;;
  lesson)
    text=${2:?lesson text}; hh=${3:-}
    python3 -c 'import json,sys; print(json.dumps({"text":sys.argv[1],"householdId":sys.argv[2] or None}))' "$text" "$hh" |
      remote "-X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/intake/lessons"
    echo ;;
  read)
    id=${2:?item id}
    [[ "$id" =~ ^[0-9a-f-]{36}$ ]] || { echo "bad id" >&2; exit 1; }
    echo '{"op":"read"}' |
      remote "-m 600 -X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/intake/$id"
    echo ;;
  preview)
    id=${2:?item id}
    [[ "$id" =~ ^[0-9a-f-]{36}$ ]] || { echo "bad id" >&2; exit 1; }
    echo '{"op":"preview"}' |
      remote "-X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:8097/api/internal/intake/$id"
    echo ;;
  *) sed -n '2,14p' "$0"; exit 2 ;;
esac
