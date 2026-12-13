#!/usr/bin/env bash
# Ship the committed app to collegechoice.orangepulley.com: push, build here, copy to do02, restart.
#   ./deploy/deploy.sh
# Builds locally (do02 has 1 CPU, 2 GB and other sites to serve). The build has no native modules,
# so a macOS build runs as-is on the Linux server.
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=do02
PORT=8097

if [ -n "$(git status --porcelain -- src drizzle public deploy package.json package-lock.json next.config.ts)" ]; then
  echo "Uncommitted changes. Commit them first, so the live site matches a commit." >&2
  git status --short -- src drizzle public deploy package.json package-lock.json next.config.ts >&2
  exit 1
fi

git push origin HEAD:main
./deploy/build.sh
ssh $HOST "mkdir -p college-choice-upload"
rsync -az --delete dist/app/ $HOST:college-choice-upload/app/
rsync -a deploy/college-choice.service deploy/backup.sh $HOST:college-choice-upload/

ssh $HOST "PORT=$PORT bash -s" <<'REMOTE'
set -e
O=/opt/college-choice
U=~/college-choice-upload
# root-owned, so the service user cannot change what it runs. --safe-links keeps the relative
# symlinks Turbopack makes in .next/node_modules for external packages (pg) and drops any that
# point outside the app.
sudo rsync -a --delete --safe-links --chown=root:root --chmod=D755,F644 $U/app/ $O/app/
sudo install -o root -g root -m 755 $U/backup.sh $O/backup.sh
if ! sudo cmp -s $U/college-choice.service /etc/systemd/system/college-choice.service; then
  sudo install -o root -g root -m 644 $U/college-choice.service /etc/systemd/system/college-choice.service
  sudo systemctl daemon-reload
  echo "unit: updated"
fi
sudo systemctl restart college-choice
for i in $(seq 1 20); do curl -fs -o /dev/null http://127.0.0.1:$PORT/api/health && break; sleep 1; done
systemctl is-active --quiet college-choice && echo "web: running" || { echo "web: NOT RUNNING"; sudo journalctl -u college-choice -n 40 --no-pager; exit 1; }
curl -fsS -w "  (health %{http_code} in %{time_total}s)\n" http://127.0.0.1:$PORT/api/health
REMOTE
echo "live: $(git log -1 --format='%h %s')"
