#!/usr/bin/env bash
# Set one setting in /etc/college-choice/env on do02 (root-only), then restart the app.
# The value is typed at a hidden prompt and goes over stdin, so it never appears on a command
# line, in shell history or in this repo.
#   ./deploy/set-env.sh SENDGRID_KEY             SendGrid API key -> SMTP_URL (smtp.sendgrid.net:2525, STARTTLS)
#   ./deploy/set-env.sh BOOTSTRAP_PARENT_EMAILS  any other setting by name
set -euo pipefail
HOST=do02
name=${1:?usage: ./deploy/set-env.sh SENDGRID_KEY | NAME}
if [ -t 0 ]; then read -rsp "$name: " value; echo; else IFS= read -r value; fi
[ -n "$value" ] || { echo "empty, nothing changed" >&2; exit 1; }
# DigitalOcean blocks outgoing 465 and 587 on this droplet, so SendGrid is reached on 2525 with
# STARTTLS required (requireTLS=true: nodemailer refuses to send if TLS can't be set up).
if [ "$name" = SENDGRID_KEY ]; then
  name=SMTP_URL
  value="smtp://apikey:$value@smtp.sendgrid.net:2525?requireTLS=true"
fi
[[ "$name" =~ ^[A-Z_]+$ ]] || { echo "bad name: $name" >&2; exit 1; }
[[ "$value" != *$'\n'* ]] || { echo "value can't contain a newline" >&2; exit 1; }

printf '%s\n%s\n' "$name" "$value" | ssh $HOST "sudo python3 -I -c '
import os, sys
name, value = sys.stdin.read().split(chr(10))[:2]
p = \"/etc/college-choice/env\"
lines = open(p).read().splitlines()
out, done = [], False
for l in lines:
    if l.startswith(name + \"=\"):
        out.append(name + \"=\" + value); done = True
    else:
        out.append(l)
if not done:
    out.append(name + \"=\" + value)
tmp = p + \".new\"
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
os.write(fd, (chr(10).join(out) + chr(10)).encode()); os.close(fd)
os.replace(tmp, p)
print(name + \": set\")
' && sudo systemctl restart college-choice && echo restarted"
