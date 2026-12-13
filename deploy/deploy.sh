#!/usr/bin/env bash
# Ship the committed app to collegechoice.orangepulley.com: push, build here, copy to do02, restart.
#   ./deploy/deploy.sh
# Runs as the collegechoice deploy user (ssh collegechoice.deploy), which owns the app folder and
# may restart the service, nothing more. Builds locally (do02 has 1 CPU, 2 GB and other sites to
# serve); the build has no native modules, so a macOS build runs as-is on the Linux server.
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=collegechoice.deploy
PORT=8097

if [ -n "$(git status --porcelain -- src drizzle public deploy package.json package-lock.json next.config.ts)" ]; then
  echo "Uncommitted changes. Commit them first, so the live site matches a commit." >&2
  git status --short -- src drizzle public deploy package.json package-lock.json next.config.ts >&2
  exit 1
fi

# The unit and backup script are root's; deploy.sh can't change them. Say so if they're stale.
for f in college-choice.service:/etc/systemd/system/college-choice.service backup.sh:/opt/college-choice/backup.sh; do
  if [ "$(ssh $HOST "cat ${f#*:}")" != "$(cat deploy/${f%%:*})" ]; then
    echo "deploy/${f%%:*} differs from the server's ${f#*:}. Run ./deploy/setup-server.sh (admin) to install it." >&2
  fi
done

git push origin HEAD:main
./deploy/build.sh
# --delay-updates puts the new files in place together at the end; the relative symlinks
# Turbopack makes in .next/node_modules for external packages (pg) are kept as-is.
rsync -az --delete --delay-updates dist/app/ $HOST:/opt/college-choice/app/

ssh $HOST "PORT=$PORT bash -s" <<'REMOTE'
set -e
sudo systemctl restart college-choice
for i in $(seq 1 20); do curl -fs -o /dev/null http://127.0.0.1:$PORT/api/health && break; sleep 1; done
systemctl is-active --quiet college-choice && echo "web: running" || { echo "web: NOT RUNNING"; sudo journalctl -u college-choice -n 100 --no-pager | tail -40; exit 1; }
curl -fsS -w "  (health %{http_code} in %{time_total}s)\n" http://127.0.0.1:$PORT/api/health
REMOTE
echo "live: $(git log -1 --format='%h %s')"
