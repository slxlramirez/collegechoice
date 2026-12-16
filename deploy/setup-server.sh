#!/usr/bin/env bash
# One-time setup of keepyourkidneys.com on do02. Safe to re-run: every step checks first.
#   ./deploy/setup-server.sh            node, user, database + secrets, systemd, nginx (HTTP), backups
#   ./deploy/setup-server.sh --tls      then: certbot for keepyourkidneys.com and www (needs DNS live)
# After this, ./deploy/deploy.sh ships the app. Re-run this (not deploy.sh) after changing
# college-choice.service, backup.sh, the nginx files or the sudoers rule: those need admin (do02).
#
# Layout on do02 (same pattern as the droplet's other Next.js app, blokyz-market):
#   /opt/college-choice/node/      Node.js (official linux-x64 build, checksum-verified), root-owned
#   /opt/college-choice/app/       the Next.js standalone server, owned by the collegechoice deploy user (deploy.sh)
#   /opt/college-choice/backup.sh  nightly pg_dump, run by /etc/cron.d/college-choice-backup
#   /etc/college-choice/env        DATABASE_URL, APP_URL, BOOTSTRAP_PARENT_EMAILS, SMTP_URL, EMAIL_FROM; root-only
#   Postgres                       database + role "collegechoice" in the droplet's PostgreSQL 16 cluster
#   systemd                        college-choice.service on 127.0.0.1:8097, as the college-choice system user
#   ssh collegechoice.deploy       the collegechoice deploy user: owns app/, may restart the service
#   nginx                          sites-available/keepyourkidneys-com (the app, and www redirecting to it)
#                                  and sites-available/collegechoice-orangepulley-com (the address before
#                                  the move, 2026-12), TLS by certbot
#   /var/backups/college-choice/   the nightly dumps (14 days)
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=do02
NODE_MAJOR=24
DOMAIN=keepyourkidneys.com

if [ "${1:-}" = "--tls" ]; then
  # the A records must point at this box before Let's Encrypt can check them
  srv=$(ssh $HOST "hostname -I | cut -d' ' -f1")
  for d in $DOMAIN www.$DOMAIN; do
    ip=$(dig +short "$d" A | tail -1)
    [ "$ip" = "$srv" ] || { echo "$d resolves to '${ip:-nothing}', not $srv. Fix DNS first." >&2; exit 1; }
  done
  ssh $HOST "sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --non-interactive --redirect --keep-until-expiring && sudo nginx -t && sudo systemctl reload nginx"
  curl -fsSI "https://$DOMAIN/login" | grep -iE '^(HTTP|strict-transport)' | cut -c1-90
  exit 0
fi

# ---------- 1 · Node.js, user, directories ----------
ssh $HOST "NODE_MAJOR=$NODE_MAJOR bash -s" <<'REMOTE'
set -euo pipefail
O=/opt/college-choice
sudo mkdir -p $O /etc/college-choice
sudo chmod 755 $O
sudo chmod 700 /etc/college-choice
if ! [ -x $O/node/bin/node ]; then
  arch=$(uname -m); [ "$arch" = x86_64 ] && arch=x64; [ "$arch" = aarch64 ] && arch=arm64
  v=$(curl -fsS https://nodejs.org/dist/index.json | python3 -c "import json,sys; print(next(r['version'] for r in json.load(sys.stdin) if r['version'].startswith('v$NODE_MAJOR.') and r['lts']))")
  t=$(mktemp -d); f=node-$v-linux-$arch.tar.xz
  curl -fsS -o $t/$f https://nodejs.org/dist/$v/$f
  curl -fsS -o $t/SHASUMS256.txt https://nodejs.org/dist/$v/SHASUMS256.txt
  (cd $t && grep " $f\$" SHASUMS256.txt | sha256sum -c --quiet)
  sudo mkdir -p $O/node && sudo tar -xJf $t/$f -C $O/node --strip-components=1 && sudo chown -R root:root $O/node
  rm -rf $t
fi
echo "node: $($O/node/bin/node --version)"
id college-choice >/dev/null 2>&1 || sudo useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin college-choice
echo "user: college-choice"
REMOTE

# ---------- 1b · the collegechoice deploy user (ssh collegechoice.deploy) ----------
# Logs in with its own key (~/.ssh/id_ed25519_collegechoice), owns /opt/college-choice/app so
# deploy.sh can rsync without sudo, and may only restart the service and read its log. It can't
# touch the unit, the env file, node or the root cron backup script. The app itself runs as the
# separate no-login college-choice user, which can read the code but not change it.
pub=$(cat ~/.ssh/id_ed25519_collegechoice.pub)
ssh $HOST "PUB='$pub' bash -s" <<'REMOTE'
set -euo pipefail
id collegechoice >/dev/null 2>&1 || sudo useradd --create-home --shell /bin/bash collegechoice
sudo install -d -o collegechoice -g collegechoice -m 700 /home/collegechoice/.ssh
printf '%s\n' "$PUB" | sudo install -o collegechoice -g collegechoice -m 600 /dev/stdin /home/collegechoice/.ssh/authorized_keys
sudo install -d -o collegechoice -g collegechoice -m 755 /opt/college-choice/app
sudo chown -R collegechoice:collegechoice /opt/college-choice/app
t=$(mktemp)
printf '%s\n' \
  "# collegechoice deploy user: restart the app and read its log, nothing else (deploy/setup-server.sh)" \
  "collegechoice ALL=(root) NOPASSWD: /usr/bin/systemctl restart college-choice" \
  "collegechoice ALL=(root) NOPASSWD: /usr/bin/journalctl -u college-choice -n 100 --no-pager" > $t
sudo visudo -cqf $t && sudo install -o root -g root -m 440 $t /etc/sudoers.d/collegechoice
rm -f $t
echo "deploy user: collegechoice"
REMOTE

# ---------- 2 · database + env file (password generated on the server, never printed) ----------
ssh $HOST "DOMAIN=$DOMAIN bash -s" <<'REMOTE'
set -euo pipefail
cd /
ENV=/etc/college-choice/env
if sudo test -s $ENV; then
  echo "env: already there, left alone"
else
  pw=$(openssl rand -hex 24)
  if sudo -u postgres psql -Atqc "select 1 from pg_roles where rolname='collegechoice'" | grep -q 1; then
    printf "ALTER ROLE collegechoice WITH LOGIN PASSWORD '%s';\n" "$pw" | sudo -u postgres psql -q
  else
    printf "CREATE ROLE collegechoice WITH LOGIN PASSWORD '%s';\n" "$pw" | sudo -u postgres psql -q
  fi
  sudo -u postgres psql -Atqc "select 1 from pg_database where datname='collegechoice'" | grep -q 1 \
    || sudo -u postgres createdb -O collegechoice collegechoice
  printf '%s\n' \
    "# Keep Your Kidneys production settings. Root-only; read by systemd (college-choice.service)." \
    "# After editing: sudo systemctl restart college-choice" \
    "APP_URL=https://$DOMAIN" \
    "DATABASE_URL=postgres://collegechoice:$pw@127.0.0.1:5432/collegechoice" \
    "# Parent email(s) allowed to create the family on first sign-in (comma-separated)" \
    "BOOTSTRAP_PARENT_EMAILS=" \
    "# Outgoing mail for sign-in links, e.g. smtps://resend:API_KEY@smtp.resend.com:465" \
    "SMTP_URL=" \
    "EMAIL_FROM=\"Keep Your Kidneys <no-reply@$DOMAIN>\"" \
    | sudo install -m 600 -o root -g root /dev/stdin $ENV
  unset pw
  echo "env: written (database collegechoice, password generated)"
fi
REMOTE

# ---------- 3 · systemd, nginx, backups ----------
scp -q deploy/college-choice.service deploy/collegechoice-ratelimit.conf deploy/snippets/collegechoice-headers.conf \
  deploy/keepyourkidneys-com.conf deploy/collegechoice-orangepulley-com.conf deploy/backup.sh $HOST:/tmp/
ssh $HOST 'set -e
  cd /tmp
  sudo install -m 644 college-choice.service /etc/systemd/system/
  sudo install -m 644 collegechoice-ratelimit.conf /etc/nginx/conf.d/
  sudo install -m 644 collegechoice-headers.conf /etc/nginx/snippets/
  # never overwrite a live site file once certbot has added TLS to it
  for site in keepyourkidneys-com collegechoice-orangepulley-com; do
    if ! sudo grep -q "managed by Certbot" /etc/nginx/sites-available/$site 2>/dev/null; then
      sudo install -m 644 $site.conf /etc/nginx/sites-available/$site
    fi
    sudo ln -sf /etc/nginx/sites-available/$site /etc/nginx/sites-enabled/$site
  done
  sudo install -o root -g root -m 755 backup.sh /opt/college-choice/backup.sh
  printf "%s\n" "SHELL=/bin/bash" "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" \
    "15 3 * * * root /opt/college-choice/backup.sh >> /var/log/college-choice-backup.log 2>&1" \
    | sudo install -m 644 -o root -g root /dev/stdin /etc/cron.d/college-choice-backup
  rm -f college-choice.service collegechoice-ratelimit.conf collegechoice-headers.conf keepyourkidneys-com.conf collegechoice-orangepulley-com.conf backup.sh
  sudo systemctl daemon-reload
  sudo systemctl enable college-choice.service --quiet
  sudo nginx -t && sudo systemctl reload nginx'
echo "systemd + nginx + backups: installed"
echo "Next: ./deploy/deploy.sh, then ./deploy/setup-server.sh --tls once DNS for $DOMAIN is live."
