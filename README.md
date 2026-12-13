# College Choice

A private family workspace for choosing a college on fit and finances. Parents and the student share one household. Family finances are parent-only.

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3210. Local dev needs no database server: without `DATABASE_URL`, the app uses PGlite (Postgres running in-process) stored in `./.data/pglite`. Migrations run automatically.

### Signing in locally (no email)

Create `.env.local`:

```
APP_URL=http://localhost:3210
ENABLE_DEV_LOGIN=true
BOOTSTRAP_PARENT_EMAILS=parent@example.test
```

Then open http://localhost:3210/dev and click a family member to sign in as them. A yellow bar at the top of every page shows who you are and links back to switch. **Reset to fixtures** wipes the local database and reloads the test family from `src/db/fixtures.ts`:

| Who | Role | Notes |
| --- | --- | --- |
| Pat Example | parent | sees everything, including finances |
| Sam Example | student | no finances |
| Jordan Example | parent | invite still pending |

Dev sign-in only works when `ENABLE_DEV_LOGIN=true` **and** the app is a non-production build, so it can't be turned on for the droplet. The real email flow also works locally: with no `SMTP_URL`, the link shows on the page instead of being emailed.

Schema changes: edit `src/db/schema.ts`, then `npx drizzle-kit generate --name <what-changed>`.

## How sign-in works

- Email-only magic links, with no passwords. Links work once, expire in 30 minutes (invites: 7 days), and only a hash is stored.
- The emailed link opens a "Continue" page, and the token is spent only when you click. This stops email scanners from using up the link.
- The first parent signs in using an address listed in `BOOTSTRAP_PARENT_EMAILS`, which creates the household. Everyone else is invited from the **Family** page.
- Roles are `parent` and `student`. `requireParent()` in `src/lib/auth.ts` protects parent-only pages, and students get a 404.

## Deploying to the DigitalOcean droplet

The stack is Caddy (automatic HTTPS), the Next.js app, and Postgres, all through `docker compose`.

**1. DNS.** Add an `A` record for `college.orangepulley.com` pointing to the droplet's IP.

**2. Droplet setup** (Ubuntu, once):

```bash
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

**3. Copy the code** to `/opt/college` (`git clone`, or from your Mac: `rsync -av --exclude node_modules --exclude .next --exclude .data ./ root@DROPLET_IP:/opt/college/`).

**4. Configure:**

```bash
cd /opt/college
cp .env.example .env
nano .env   # set BOOTSTRAP_PARENT_EMAILS, POSTGRES_PASSWORD (openssl rand -hex 24), SMTP_URL
```

**5. Email.** Sign-in links need SMTP. The simplest option is [Resend](https://resend.com) (free tier). Add `orangepulley.com` as a domain there, add the DNS records it shows, and create an API key. Then set `SMTP_URL=smtps://resend:YOUR_API_KEY@smtp.resend.com:465`.

**6. Launch:**

```bash
docker compose up -d --build
docker compose logs -f app
```

Caddy gets a TLS certificate on first request. Check `https://college.orangepulley.com/api/health`.

**Updating:** copy the new code, then `docker compose up -d --build`. Migrations run on startup.

**Backups:** `deploy/backup.sh` dumps Postgres nightly (see the cron line inside it). Turning on DigitalOcean's weekly droplet backups is a cheap second layer.
