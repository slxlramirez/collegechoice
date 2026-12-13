#!/bin/sh
# Nightly Postgres dump, keeps 14 days. Run from the project folder via cron:
#   15 3 * * * cd /opt/college && ./deploy/backup.sh >> deploy/backups/backup.log 2>&1
set -eu
mkdir -p deploy/backups
stamp=$(date +%Y-%m-%d_%H%M)
docker compose exec -T db pg_dump -U college -d college | gzip > "deploy/backups/college_$stamp.sql.gz"
find deploy/backups -name 'college_*.sql.gz' -mtime +14 -delete
echo "backup ok $stamp"
