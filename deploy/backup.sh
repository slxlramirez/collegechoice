#!/usr/bin/env bash
# Nightly Postgres dump of the collegechoice database, keeps 14 days. Runs as root on do02 from
# /etc/cron.d/college-choice-backup (installed by deploy/setup-server.sh):
#   15 3 * * * root /opt/college-choice/backup.sh >> /var/log/college-choice-backup.log 2>&1
set -euo pipefail
cd /
dir=/var/backups/college-choice
install -d -m 700 -o root -g root "$dir"
stamp=$(date +%Y-%m-%d_%H%M)
out="$dir/collegechoice_$stamp.sql.gz"
# pg_dump as the postgres superuser over the local socket (peer auth); no password needed
sudo -u postgres pg_dump --no-owner -d collegechoice | gzip > "$out.tmp"
mv "$out.tmp" "$out"
chmod 600 "$out"
find "$dir" -name 'collegechoice_*.sql.gz' -mtime +14 -delete
echo "$(date -u +%FT%TZ) backup ok $out ($(du -h "$out" | cut -f1))"
