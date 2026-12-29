# Keep Your Kidneys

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

**Trying the first sign-in.** The fixtures include the invite code `KIDNEYS` (100 uses, never expires): open http://localhost:3210/start?code=KIDNEYS to start a brand-new family as a parent or as a student, with any email. The link shows on the page. **↺ Welcome** next to anyone on `/dev` signs in as them with their welcome undone, to see it again. Without an `ANTHROPIC_API_KEY`, the resume upload fills in clearly labeled sample data instead of reading the file.

Dev sign-in only works when `ENABLE_DEV_LOGIN=true` **and** the app is a non-production build, so it can't be turned on for the droplet. The real email flow also works locally: with no `SMTP_URL`, the link shows on the page instead of being emailed.

Schema changes: edit `src/db/schema.ts`, then `npx drizzle-kit generate --name <what-changed>`.

## Brand

The brand guide is [docs/BRAND.md](docs/BRAND.md), with a live version in the app at **/brand** (linked in the footer). Colors are tokens in `src/app/globals.css`, and the shared pieces are in `src/components/brand.tsx`: the logo mark, `PageHeader`, `SectionTitle`, the calendar `DateTile` for to-dos, and `DueChip` for deadlines. Every date takes the urgency colors (overdue red, this week amber, this month navy, later slate) plus words. Use those rather than a hard-coded hex.

## How sign-in works

- Email-only magic links, with no passwords. Links work once, expire in 30 minutes (invites: 7 days), and only a hash is stored.
- The emailed link opens a "Continue" page, and the token is spent only when you click. This stops email scanners from using up the link.
- **A new family starts with an invite code** at **/start** (`/start?code=BEAN-7K4P` fills it in). They pick parent or student and give their email. The link they get creates the household and their account when it's opened, and that's when the code is used up, so a code can't make accounts for addresses nobody owns. Someone who already has an account just gets a normal sign-in link. Codes are in `access_codes` (`src/lib/access-codes.ts`); each household records the code it started with.
- **Making codes** (from the Mac):

  ```bash
  ./deploy/codes.sh new "Maria's family"            # one use, 30 days; prints the code and a /start link to text them
  ./deploy/codes.sh new "Spring pilot" 10 60        # 10 uses, 60 days (days 0 = never expires)
  ./deploy/codes.sh custom KIDNEYS2027 "Pilot" 5    # a code you choose
  ./deploy/codes.sh list                            # uses, expiry and the families each one started
  ./deploy/codes.sh revoke BEAN-7K4P
  ```

- **Everyone else is invited** from inside. Parents invite anyone from the **Family** page or the end of their welcome. A student can invite a parent only while the family has no parent at all (a family the student started); once there is one, only parents invite, so a student can't add a second address of their own as "parent" and see the finances (`canInvite()` in `src/lib/invites.ts`). A student can resend or cancel only an invite they sent. Invites make the account and email a link that works for 7 days.
- Only existing members can get a sign-in link from /login. Any other address gets the same "check your email" screen, but nothing is sent and no account is made.
- `BOOTSTRAP_PARENT_EMAILS` still creates a household on first sign-in for a listed address. It's off in production (commented out since 2026-12-16); use invite codes instead.
- Roles are `parent` and `student`. `requireParent()` in `src/lib/auth.ts` protects parent-only pages, and students get a 404.

## First sign-in: the welcome

Everyone whose `users.welcomed_at` is empty is sent to **/welcome** before anything else (`src/app/welcome/`). It replaces the old theme-then-name steps, and it asks for the Terms and Privacy agreement itself, so a new person's first screen is the welcome, not a legal page (`/agree` still handles re-agreeing after a version change).

1. **Hello.** Why we're here: an itemized receipt of the college process (portals, passwords, essays, forms in all caps), ending in "Kidneys you'll actually sell: 0". Per the brand guide, the joke is on the process and the price, never the family, and there's no dollar sign near it.
2. **The basics.** Name (pre-filled for invited people: "Leo, right?"), the family's name for parents, a look (theme and light/dark, in one row), and the agreement.
3. **Parents: six quick taps,** all multiple choice: how paying for college feels, income band, kids in college at once, whether money is tighter than the tax return shows, which money to chase first (merit, both, need-based, or "you pick"), and what would make it a win. The answers go in the family profile (`payFeeling`, `incomeBand`, `kidsInCollege`, `tighter`, `aidChoice`, `goals`).
   - **The lean** is `aidPreference`: their pick, or for "you pick", `suggestLean()` in `src/lib/parent-path.ts` (under $60k → need first; $60–100k → both, need first if money is tighter; $100–150k → both; $150–250k → merit first unless money is tighter or two are in college; over $250k → merit first). It sets the Scholarships page's default filter (merit only for merit-first families), what the scholarship matcher and the coach's read are told, and the order of the path. Nobody is ever labeled by income: the screen says "We'll lead with merit", "We'll chase both" or "We'll lead with need-based aid".
   - **The path** (`buildPath()`): bring in the student, add schools, then scholarships / FAFSA and CSS / special circumstances (only if money is tighter) in the lean's order, forwarding school emails (if they picked "never missing a deadline"), and the full family profile. It's on the parent's Home until every step is done, and each step checks itself off from what the family has actually done (`src/lib/parent-path-facts.ts`). The end of the welcome also invites the student and offers to read the student's resume into their profile before they've signed in. A second parent whose family already did the quiz goes straight to the path.
4. **Students:** if the family has no parent yet, invite one (or skip). Then **two ways to build the profile**: upload a resume (the recommended way: it's read straight into the profile, filling only what's empty, and the walkthrough opens with a "we filled in what your resume says" note), or fill it in by hand.

`/welcome?step=quiz` (parents) and `?step=routes` (students) reopen those parts later; Home's path links to the quiz as "change answers". Existing members were marked welcomed by the migration, so only people who haven't signed in yet see it.

## Production: keepyourkidneys.com

Live at https://keepyourkidneys.com (www.keepyourkidneys.com redirects there). Code: https://github.com/slxlramirez/collegechoice (`main` is what's deployed).

It runs on the shared DigitalOcean droplet **do02** (157.230.51.147) the same way as the droplet's other apps, with no Docker. nginx terminates TLS (Let's Encrypt via certbot) and proxies to a hardened systemd service that runs the Next.js standalone server. Data is in the droplet's own PostgreSQL 16. Two SSH hosts in `~/.ssh/config` reach it. `collegechoice.deploy` logs in as the app's own `collegechoice` user only (key `~/.ssh/id_ed25519_collegechoice`): it owns the app folder and may restart the service and read its log, nothing else. `do02` is the admin user with sudo, for settings and server changes (root login is off).

**The address before 2026-12-16** was collegechoice.orangepulley.com. It redirects to the same page on keepyourkidneys.com, query included, so old bookmarks and links already emailed (sign-in links, invites) still work; sessions don't carry over, so everyone signs in once on the new address. Its intake address (intake@collegechoice.orangepulley.com) was retired the same day: its SendGrid host and MX record are gone. Server, database, user and service names still say `collegechoice` / `college-choice` on purpose: renaming them changes nothing anyone sees.

| What | Where on do02 |
| --- | --- |
| App (Next.js standalone, owned by the `collegechoice` deploy user) | `/opt/college-choice/app/` |
| Node.js 24 (its own copy) | `/opt/college-choice/node/` |
| Service | `college-choice.service` on `127.0.0.1:8097`, run as the no-login `college-choice` user (can read the code, not change it) |
| Settings and secrets (root-only) | `/etc/college-choice/env` |
| Database | `collegechoice` database and role in the PostgreSQL 16 cluster |
| nginx sites | `/etc/nginx/sites-available/keepyourkidneys-com` (the app, and www redirecting to it) and `collegechoice-orangepulley-com` (the old address), plus `snippets/collegechoice-headers.conf` and `conf.d/collegechoice-ratelimit.conf` |
| Backups | `/var/backups/college-choice/`, nightly at 03:15 from `/etc/cron.d/college-choice-backup` |

### Updating the live site

Commit, then from your Mac:

```bash
./deploy/deploy.sh
```

This pushes `HEAD` to GitHub `main` and builds locally (the droplet has 1 CPU and other sites). Then, as `collegechoice.deploy`, it copies `dist/app/` to the droplet, restarts the service and checks `/api/health`. The systemd unit and `backup.sh` belong to root, so `deploy.sh` can't change them; it warns if they differ from the repo, and `./deploy/setup-server.sh` installs them. Migrations run on startup. It refuses to run with uncommitted changes in `src/`, `drizzle/`, `deploy/` and similar, so the live site always matches a commit.

### Settings

`/etc/college-choice/env` (root-only) holds `APP_URL`, `DATABASE_URL` (password generated on the server), `BOOTSTRAP_PARENT_EMAILS`, `SMTP_URL`, `EMAIL_FROM`, `ANTHROPIC_API_KEY` and `FAMILY_HOME_STATE`. See `.env.example` for what each one does. To change one, run this from the Mac:

```bash
./deploy/set-env.sh BOOTSTRAP_PARENT_EMAILS   # or any other setting name
```

It asks for the value at a hidden prompt, sends it over stdin (never on a command line or in shell history), writes it to the env file and restarts the app.

`ENABLE_DEV_LOGIN` is never set here, and production builds ignore it anyway (`/dev` is a 404).

**Email.** Sign-in links go out through SendGrid SMTP from `no-reply@keepyourkidneys.com`, which is only for sending: there are no mailboxes at keepyourkidneys.com. The domain is authenticated in SendGrid (the `s1`/`s2._domainkey` records in GoDaddy DNS). Its DMARC record (`_dmarc`, `p=quarantine`) sends mail from the domain that SendGrid didn't sign to spam, so send as keepyourkidneys.com only through SendGrid. Each message turns SendGrid's click and open tracking off (`X-SMTPAPI` in `src/lib/email.ts`), so sign-in links are never rewritten. To set or rotate the key:

```bash
./deploy/set-env.sh SENDGRID_KEY
```

This stores `SMTP_URL=smtp://apikey:KEY@smtp.sendgrid.net:2525?requireTLS=true`. Port 2525 is used because DigitalOcean blocks outgoing SMTP on 465 and 587, and `requireTLS` makes the connection use STARTTLS encryption. Without `SMTP_URL`, production refuses to send. Unlike `blokyz-market`, the service unit has no localhost-only network restriction, so it can reach SendGrid.

### Student walkthrough and profile

A student's first visit goes to **/onboarding**, a walkthrough. The steps are basics (including gender, since some scholarships are only for women or men; a parent can also set it on the student's Profile), numbers, activities, honors, goals, what they want in a college, and "scholarship unlockers". The last is all optional, in four groups: who you are (race and ethnicity as the federal standard asks it, pick all that apply; heritage specifics; languages), your story (first-gen, military family, citizenship, a disability or learning difference, foster care), what you're part of (scouting, faith, anything else), and "weird, but real" (left-handed, really tall, a twin, duck calling). It says plainly that parents can see the profile. LGBTQ+ isn't asked, on purpose: parents see the profile and the coach's read, so the app could out a student to their family. Each step is saved to `student_profiles` as it's completed. Two small **Claude Haiku 5.5** calls keep the AI cost to fractions of a cent (`src/lib/profile-ai.ts`):

- an optional **resume upload** (PDF or image) pre-fills activities, honors and scores
- finishing the walkthrough gets one **coach's read**: strengths, story themes, scholarship angles and follow-up questions, capped at 6 reads per student

**/profile** shows the profile and the read to the student and parents.

**Family profile (parents only, /finances).** Records merit vs need preference, income band, yearly budget, 529 savings, parents' employers and affiliations. It drives the scholarship fit check (employer and affiliation awards, and need-based awards marked unlikely for merit-first families) and the aid outlook. **Family support** (the 529's yearly amount plus what the parents plan to pay) comes off the gap at every school. The student doesn't see it unless a parent ticks "Share family support", and then only as one combined yearly number.

### Scholarships

**/scholarships** lists outside scholarships: San Antonio Area Foundation (the EPIC common application plus its funds), San Antonio and Bexar County, Texas statewide, and national merit and engineering awards. They come from research done in a Claude Code session and are loaded with:

```bash
./deploy/scholarships.sh load saaf.json sa-local.json texas.json national.json   # validates, dry-runs, then upserts into every family
./deploy/scholarships.sh match                                                  # re-rank each family's list against its student (Haiku)
```

The JSON follows `ScholarshipFindingSchema` (`src/lib/scholarship-schema.ts`). Re-loading updates the facts for the same name and provider and never touches status, fit, notes or won amounts. **Every family gets the same researched list:** a load goes into every family, and a family that starts later (an invite code) gets a copy of the facts when it's created (`seedScholarships()` in `src/lib/scholarship-catalog.ts`). Only the facts are copied, never another family's status, fit, notes or wins; a new family's copies start as "new" with no fit until its student's walkthrough is done. `matchScholarships()` sets each one's fit (strong, possible or unlikely, with a reason) in one Haiku call per 60 scholarships. It runs when the walkthrough is finished, when the student's gender changes on Profile, and from the **Re-check fits** button.

The page has two parts, like the school list. **Going for** is a grid of the scholarships the family is tracking: status (Planning, Applying, Submitted, Won, Not selected), deadline, and its to-do, with totals on top. **Everything we found** is the full researched list, where **+ Track** moves one up into the grid and **Skip** sets it aside. Tracking adds an "Apply: …" to-do with the deadline to the game plan (for both student and parents), so it also shows up in Up next and in today's one thing. Checking that to-do off marks the scholarship submitted. Untracking removes the open to-do. `src/lib/scholarship-tracking.ts` keeps the two in step, and the timeline shows "Going for", "Submitted", "Won" and "Not selected" moments. Home lists the open ones under **Scholarships we're going for**. **Won scholarships reduce the gap at every school**, since they go with the student.

### Aid outlook (parents only for now)

**/outlook** shows the latest `recommendations` row. It gives each school's likely final aid, the merit still possible, a realistic need-aid view for the family's income, an estimated gap range and next moves. It also lists the best scholarship bets and things to watch out for. It's written in a Claude Code session from the profiles, awards, costs and scholarship list, then stored with:

```bash
npx tsx scripts/recommendations-to-sql.ts <household-id> outlook.json | ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1'
```

Between reviews, each school's entry keeps itself current (`src/lib/outlook-refresh.ts`): when an award is added, corrected or removed, the yearly cost changes, or a decision arrives (by email, paste or on the school page), Claude rewrites that one school's paragraph, merit note and next moves from what's on file and saves a new `recommendations` row. The "gap if nothing more comes" is computed from the cost and the awards, not written by the model. It needs `ANTHROPIC_API_KEY`; `OUTLOOK_AUTO=0` turns it off and `OUTLOOK_MODEL` picks the model (Claude Sonnet 5.5 by default). The summary, scholarship bets and watch-outs are still only rewritten in a review.

Students can't open it until `OUTLOOK_OPEN_TO_STUDENTS` (`src/lib/outlook-access.ts`) is turned on. When it's on, the student's view has no summary and no need-based notes. It also drops any sentence or item that mentions family money: income, the budget, the 529, savings, taxes or hardship (`src/lib/outlook-privacy.ts`). The loading script lists those lines. While the outlook is open to students, the script refuses to load them unless you pass `--hide-from-student`. `RecommendationsSchema` tells the writer which fields the student reads.

### Loans and Payback

Loans close the gap at what reaches the school after the origination fee. Loans listed in award letters are shown on the school page but not added, since they're the same federal loan.

- **The student's loan** is set on the student's profile (by the student or a parent) and in the walkthrough's loan step. It can be off, **Max it out** (the federal limit: $5,500, $6,500, then $7,500 a year) or a set amount per year. Everyone in the family sees it.
- **Parent PLUS** is set on the parent profile and in the parent walkthrough, next to an explainer of how it differs from the student's loan. It's part of family support, so the student sees it only inside the combined number, and only when a parent shares family support.
- **/payback** opens a school only once its gap is $0. It shows four-year borrowing, interest before payments start, the Tiered Standard payment and the total repaid. Parent PLUS appears for parents only. Against typical pay for the student's program at each school, it shows the payment as a share of pay and the income-based plan's (RAP) payment.

**Every year:** limits, rates, fees and repayment rules live in `src/lib/loan-rules.ts`. Rates are set each May for loans made July 1–June 30, so update the file in June. After `reviewBy` passes, parents see a note on Finances and Payback.

Typical pay comes from College Scorecard field-of-study earnings, researched in a Claude Code session for the student's major at each school, and loaded with:

```bash
npx tsx scripts/earnings-to-sql.ts <household-id> earnings.json | ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1'
```

The JSON follows `ProgramEarningsListSchema` (`src/lib/earnings-schema.ts`).

### Playing with the numbers (Outlook)

Outlook's gap bars are drawn by `src/lib/gap-model.ts`. Money closes each school's gap in this order: aid in hand and outside scholarships (locked facts), extra merit the aid outlook thinks is possible (a guess), the 529, cash, the student's loan, and Parent PLUS last. Loans are borrowed only as the gap needs, at the yearly limits, and count after the fee.

Parents get **Play with the numbers** above the bars:

- **The sliders:** the 529 per year (capped at the balance spread over four years), cash, more merit (a share), the student's loan and Parent PLUS. They start from the profiles, and the bars and headline numbers move as you slide.
- **Loan costs:** when loans are on, it shows what they'd cost to repay, and a per-school table of what's borrowed and repaid.
- **Saved models:** up to three named ones per person (`saved_models`), to load or delete.
- **Make this our plan:** writes the changed values back to the profiles after a confirmation that lists them. That's the 529's yearly amount, what you pay and Parent PLUS on the parent profile, and the student's loan on theirs. The merit guess is never saved.

The What-if page and its Ask AI were removed for now (in git at `347368c`). The `ai_requests` table stays for when AI comes back.

### Terms, privacy and agreement

`/terms` and `/privacy` are public pages, written in plain language from what the app actually collects and which outside services handle it. Have a lawyer review them before relying on them.

`src/lib/legal.ts` holds the operator's name, contact email, governing state and the version of each document.
- **While any of the three is blank:** the pages show a draft banner and nobody is asked to agree.
- **Once all three are filled in:** each person must tick an agreement at `/agree` before using the app. They're asked again whenever a version changes.
- **What's recorded:** each agreement goes in `agreements` with the exact wording, the versions, the time, the IP address (nginx's `X-Real-IP`) and the browser. Parents see each member's latest agreement on the Family page.
- **Testing locally:** `LEGAL_PREVIEW=1 npm run dev` runs the flow before the blanks are filled.

Update the Privacy Policy, and bump its version, whenever a new kind of data or a new outside service is added.

Loans, Payback, What if, Finances and Outlook carry an "educational estimates, not advice" notice (`NotAdvice` in `src/components/loan-cost.tsx`). Every loan amount shows what it costs to repay per dollar that reaches the school.

### Financial aid (parents only)

**/aid** is where each school's aid stands: the forms it asks for and its priority date (from research), whether the FAFSA and CSS Profile are in, whether a need-based offer has come, and where the special-circumstances request is. Each school shows its one next step. Forms come first: a school can't reconsider a need calculation it hasn't made. Parents record dates under **Update**; they're stored in `aid_status` (`src/lib/aid-status.ts`) and never go in the change log.

### Packets (parents only; the last step of Special circumstances)

**/aid/special-circumstances/packets** puts together one PDF for one school, scholarship or other reader: a letter worded for it, then the documents a parent picked. It needs no case, so a parent can start here. The code is `src/lib/packets.ts` (rules both sides use: `src/lib/packet-schema.ts`).

- **Letters.** `shared_letters` holds one for schools and one for scholarships. A packet (`aid_packets`) follows its shared letter until its own copy is changed (`subject`/`body` null = follows). `{name}` becomes the reader's name; `[[gaps]]` and `[brackets]` are flagged. The date, addresses, signature and enclosure list are added when it prints. A packet can carry a character limit and a page limit.
- **Documents.** None are picked to start with. Part of a file can go (`pages`, like `1-2`). Health papers in a scholarship packet get a caution. Packets are built on request and never stored.
- **Sending.** Marking a school's packet sent also updates `aid_status`.

### Stored documents

All document bytes (`appeal_files`, for Packets and Special circumstances) go through `src/lib/file-vault.ts`. Don't read `appeal_files.data` any other way.

- **Encrypted** with AES-256-GCM. The key is `FILES_KEY`, in the server's env file and not in the database, so a database dump can't be read without it. Someone who controls the server can still read the files. Files from before encryption are encrypted at the next start.
- **Set the key before the first deploy** that has this, and keep a copy in a password manager. Without it uploads are refused; if it's lost or changed, stored files can't be opened. An app version from before encryption can't open encrypted files, so don't roll back past it.
- **Packets only** (`packet_only`) files are never read by the AI or served to a review session (`deploy/appeal.sh file` gives a 404), and their names aren't listed there either. That's the default everywhere except Tell it and the parent walkthrough, whose files are there to be read.
- **Deleted by date.** A year after upload unless a parent changes it. Parents are emailed two weeks before, and nothing is deleted until that email is at least a week old. Deleted files stay in backups for up to 14 days, encrypted.
- **Record.** `file_events` lists who added, opened, packed, read or deleted each document; parents see it on /aid/special-circumstances/packets.

### Special circumstances (parents only)

**/aid/special-circumstances** walks a family through building a case for a financial aid review (an illness, disability, caregiving or job change that limits income). The old address, `/finances/appeal`, redirects there. A case is built as **claim → request → proof**: a claim is something true about the family, a request is the adjustment it supports, and a proof is the document that backs it. Requests and proofs come from a curated catalog (`src/lib/aid-catalog.ts`), so a read can pick an adjustment but never invent one. The catalog also says where each request works: the FAFSA ignores the family home, so a home equity request only applies at schools that use the CSS Profile.

The six steps share one packet (`appeal_packets`, `appeal_files`):

1. **Tell it.** The whole story in the parent's own words (`notes`), the walkthrough's answers, and any documents they already have. **Build my case** reads it all.
2. **Sort it out** (`/aid/special-circumstances/interview`). Everything the case needs from the family, one item at a time with a progress bar (`src/lib/appeal-sort.ts`). What doesn't add up carries its own way out, written when the case is built: **wording** (what they said next to what the letter will say; agree, write their own, or say it isn't right), **fact** (one box) or **choice** (two to four answers). The open questions follow as facts, then facts found in the documents to accept or dismiss. Nobody goes back to edit their story. What they settle is kept in `appeal_packets.interview` under the item's id and goes into the next read and the letter ("Use this wording: ..." is used as written; "Not right: ..." is taken as a correction), so the case is rebuilt when the list is empty. Cases stored before conflicts carried a fix show each one with a single "Understood" answer.
3. **The case.** The angle: the one-sentence argument, the claims, what to ask for and where it works, and a keep-or-cut verdict on everything the family raised.
4. **The letter.** The case told professionally (`AppealLetterSchema` in `src/lib/appeal-letter-schema.ts`, stored in `appeal_letters`): an opening, the story, one paragraph per request and a closing. Parents edit every part, and say who signs it (`appeal_packets.sender`). A fact the draft doesn't have is written `[[like this]]`, shown highlighted, and counted as a gap until it's filled in.
5. **Proof.** The documents the claims need, **required** first and **optional** after (each proof in the case says which; older cases fall back to the catalog), each with what this family's copy has to show. Files uploaded here are filed under their item (`appeal_files.doc_type`); an item can also be marked requested or not needed (`appeal_packets.proof_status`).
6. **Packets** (see above). **What to ask each school** (`/aid/special-circumstances/schools`), linked from it, has one ready-made packet per school (`schoolPackets` in `src/lib/appeal-letter.ts`): the letter with only the requests that school's forms can act on, a one-page financial snapshot, and the proof those requests rest on. It lists what still stands in the way, and downloads as one PDF from `/aid/special-circumstances/packet/<school id>` (`?only=letter` for the letter alone), built by `src/lib/appeal-packet-pdf.ts` with pdf-lib. The app doesn't send anything: parents send it the way each office asks and mark it sent. The questions for each aid office and the student's ID there (`aid_status.student_id`) are on this step too.

The case is `AppealCaseSchema` (`src/lib/appeal-case-schema.ts`), stored in `appeal_cases`; the latest row wins, and the pages flag it as out of date when the story, answers or files change after it was built. The school-by-school likelihood read from before (`AppealPlanSchema`, `appeal_plans`) is still there, on the Schools step. Students can't open any of it, and none of it goes in the change log or timeline.

Parents can also start from the **parent walkthrough** (`/onboarding`, `src/app/onboarding/parent-wizard.tsx`), whose optional **story** step asks the leading yes/no questions (health limiting work, caregiving, an income drop, income by year) and takes documents by type. Those answers land in `appeal_packets.answers` and show on **Tell it**.

With `APPEAL_AUTO=1` (and the API key), **Build my case**, **Draft my letter** and **Read against my schools** run Claude Opus 5.5 right away (`src/lib/appeal-case-ai.ts`, `src/lib/appeal-letter-ai.ts`, `src/lib/appeal-ai.ts`). Case reads are capped at 12 a month per household and letter drafts at 8, and each one is recorded in `ai_requests` with its tokens and estimated cost. Otherwise the request waits and is read in a Claude Code session. While it waits, email carries it (`src/lib/appeal-notices.ts`): the parent who asked gets "we have it, it's being built" at once, `OPS_EMAIL` (comma-separated) gets "a family is waiting" with the household id and the command to run, and every parent who has signed in gets "it's ready" when the `*-apply` below stores the result (its reply says how many were `emailed`). Asking again while still waiting sends nothing more. The emails name the step and link to it, and carry nothing from the story, documents or case:

```bash
./deploy/appeal.sh case-pending                          # families waiting for a case: story, answers, files, colleges, the catalog, instructions
./deploy/appeal.sh file <file-id> <out-file>             # download a file to read it (scratchpad; delete after)
./deploy/appeal.sh case-apply <household-id> case.json   # store the case (rejected if a request names no claim)
./deploy/appeal.sh letter-pending                        # families waiting for a letter: the case, the story behind it, who is writing, instructions
./deploy/appeal.sh letter-apply <household-id> letter.json  # store the letter (rejected unless it has one paragraph per request in the case)
./deploy/appeal.sh pending                               # waiting school-by-school reads
./deploy/appeal.sh apply <household-id> plan.json        # store that plan
```

### Legacy

The parent profile asks which colleges the parents graduated from (`parentColleges`). Matching schools (`src/lib/legacy.ts`) get a **Legacy** chip in the schools table and a card on the school page: mark legacy on the application, plus the school's legacy award from research with a prefilled "add to aid" form. It goes in as aid at that school only (for example Trinity University's one-time $1,000). It isn't an outside scholarship, which would count at every school. The colleges and any scholarships the parents won themselves also go into scholarship matching.

### Today's one thing

Home opens with **"If you do nothing else today, do this"**: one pick per person per day (`daily_focus`, `src/lib/focus.ts`). Candidates are that person's own to-dos (student, parent or both), strong-fit scholarships with deadlines inside 45 days, and setup steps (the walkthrough, the family profile). They're weighed the same way as the three to watch (next section), plus a last-call boost: a school's own deadline in its final days goes first even when it's small, because tomorrow it can't be done at all. There's no AI: it's instant and free, and the reason line is written from the facts. There's no Done button: the card turns done (and builds a 🔥 streak) once the thing itself is done, wherever that happens: the to-do checked off on the plan or the scholarship board, the scholarship tracked or skipped, the walkthrough finished. If someone else in the family did it, that person gets the next pick instead. A scholarship to decide on gets **+ Add to scholarships**, which puts it on the board and the game plan and emails the rest of the family (see Scholarship emails below). Anything else gets **Go do it →**, a link to where it's done. Once it's done, the next two picks appear.

### Three to watch (big rocks)

Under today's one thing, Home shows **Three to watch**: the biggest things ahead of the whole family, ranked by what they cost to miss rather than by what's due next (`src/lib/big-rocks.ts`, pure functions; `src/lib/big-rocks-data.ts` loads the inputs). Nothing is stored and there's no AI. Each open thing gets a score of **stakes × firm × lead time × school**:

- **Stakes (1–10):** what's lost. The application itself and the decision/deposit are 10; FAFSA and CSS Profile 9; the aid checklist (verification) 8; the school's own scholarships and asking for more aid before committing 7; housing, honors/major, accepting aid 6; down to a visit at 3. Outside scholarships run 3–7 by dollars. Anything under 5 is never a big rock, however soon it's due.
- **Firm (×1.3):** the date is the school's own (`tasks.firm`, a published priority date, a scholarship deadline), not the family's target.
- **Lead time:** counted from the day to begin (`tasks.start_date`, else the step's usual prep time), not the due date. It climbs from 1 to 2 across the prep window, fades over the two months before it, and never reaches zero. A missed firm date stays loud for a week (a call can still save it), then quiets. A big step with no date at all gets a flat 0.5 and the label **No date yet**.
- **School:** the student's first three choices and admitted schools count more, a school still only being considered a little less; once the family commits, every other school drops to a quarter.

The same thing at several schools is one rock (the FAFSA at four schools is "The FAFSA", led by the most pressing school, the rest listed under "Also"). Rocks also come from things nobody put on the plan: a school's published aid priority date, the next application round at a school not yet applied to, asking for more aid (two weeks before the decision date), and expected news whose window passed with nothing recorded. Each card says when to begin and why it's on the list (the `WHY` lines: what goes wrong for families who let it slide). The to-do that is already today's one thing is left out. Adding a standard step means giving it stakes and a `WHY` line. `npx tsx scripts/check-big-rocks.ts` checks the ranking against the cases it exists for.

### People at each school

Each school page has a **People** section (`contacts`), grouped by what to contact them for: your admissions counselor (highlighted), admissions, money (financial aid and scholarships), engineering and honors, and everything else. There are three sources:

- **research:** offices and the San Antonio/Texas admissions counselors, loaded with `npx tsx scripts/contacts-to-sql.ts <household-id> texas.json out-of-state.json | ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1'`, using `ContactFindingSchema` in `src/lib/contact-schema.ts`
- **email:** the intake reader's `add_contact` action records whoever signs or sends a school email, with "wrote to us" and the date
- **manual:** "Add someone you met or talked to"

Matching is by email, or by name when there's no email, and only missing fields are filled in. Contacts from emails or added by hand are never overwritten.

### The gap

The point of the app is the **gap**: each school's published cost of attendance per year, minus known merit aid and financial aid (need-based grants plus work-study), outside scholarships won and the family 529's yearly amount (parents always; the student only when a parent shares it). Loans don't close it. `gapOf()` in `src/lib/school-data.ts` computes it. It appears as the **Gap / yr** column in the schools table, the "Gap to close" card on each school page (with the four-year total), and **Close the gap** on Home, which lists admitted schools first, smallest gap first. Aid comes from award letters, entered on the school page or forwarded to the Inbox.

### School research

When a school is added, a background job (`src/lib/enrich.ts`, one school at a time) looks it up:

1. **Wikidata** (no key needed): website, coordinates for the map, city and state, IPEDS id, and the logo, plus the school site's own icon. Images are stored in Postgres and served from `/schools/[id]/image`.
2. **Claude web research** (`src/lib/research.ts`, `claude-opus-5-5` with web search and web fetch): costs, application rounds, aid forms and deadlines, scholarships, and a to-do list. The results are stored in `schools.profile`, and each to-do becomes a task in the game plan (`/plan`). This step needs `ANTHROPIC_API_KEY` **and** `RESEARCH_AUTO=1`. Without it, schools show `no_key` and research starts automatically once the key is set (the startup hook in `src/instrumentation.ts` re-queues them). Each school costs roughly $0.50–$1.50 in API usage. A school page's **Research again** button reruns it, keeping tasks someone already checked off.

```bash
./deploy/set-env.sh ANTHROPIC_API_KEY
./deploy/set-env.sh FAMILY_HOME_STATE   # e.g. TX: research then reports in-state vs out-of-state costs
```

**For now, research runs in a Claude Code session instead of through the API.** There's no API key on the server, so new schools stop at `no_key` after the Wikidata step. To research them, ask Claude Code to research the school(s). It writes one JSON file per school that matches `SchoolProfileSchema` in `src/lib/research-schema.ts`, the same shape the API research produces. Then load them:

```bash
npx tsx scripts/research-to-sql.ts --dry-run "Trinity University=trinity.json" > research.sql   # check against the live DB, no changes
ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < research.sql
npx tsx scripts/research-to-sql.ts "Trinity University=trinity.json" > research.sql             # then for real
ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1' < research.sql
```

The script validates each file, stores it as the school's profile (`research_status = done`) and replaces the school's open research tasks, keeping tasks someone already checked off. School names must match exactly. Once `ANTHROPIC_API_KEY` is set, the app does this itself for every new school.

### Email intake

Forward a school's email to **intake@in.keepyourkidneys.com** from your own address, or paste it on the **Inbox** page. PDFs work in both places, e.g. a portal page saved with "Download as PDF": up to 6 files, 8 MB each and 15 MB per email. Images and text files are read too. Award letters, admission decisions, portal notices and deadline reminders all work. Each one is read into a small set of changes: school status, awards, to-dos, checking off a to-do, notes, or a new school. Anything you write above a forward (or in the note box when pasting) counts as your own report: "the portal now shows a $5,900 grant" is recorded as an award even when the school's email gives no amounts, and marked as reported by you. The changes are applied to the sender's family, and each one is listed on the Inbox item.

**Safety** (`src/lib/intake.ts`):

- The webhook URL has a secret (`INTAKE_TOKEN`).
- Mail must be addressed to the intake address.
- The From address must belong to a family member. Anyone else's mail is dropped, not stored.
- The email must be authentic: DKIM passes for the sender's domain, or SPF passes for the same envelope domain. A forged sender is held unread.
- Automatic replies are dropped, and each family gets at most 40 items a day.
- Reading can only produce the actions in `src/lib/intake-schema.ts`: adding things, correcting an award, a to-do or a school's yearly cost, and removing an award or a to-do. A removal is carried out only when the sender wrote something themselves (above the forward, in the note box, or a message they typed); a bare forward can't remove anything. Every change is in the school's history with what was there before. No accounts change, and instructions inside a forwarded email are never followed. Every action is checked against the sender's family before it's applied.

**Setup** (done once). Intake is on the `in` subdomain so the main domain's mail stays free for real mailboxes or a forwarder later:

1. GoDaddy DNS for keepyourkidneys.com: an **MX** record, host `in`, value `mx.sendgrid.net`, priority 10.
2. SendGrid (the account where keepyourkidneys.com is authenticated) → Settings → Inbound Parse → Add Host & URL. Use host `in`, domain `keepyourkidneys.com`, and URL `https://keepyourkidneys.com/api/intake/<INTAKE_TOKEN>`. Leave both boxes unticked (spam check, raw MIME). SendGrid passes on mail for any name at in.keepyourkidneys.com; the app keeps only the addresses in `INTAKE_ADDRESS` (default `intake@in.keepyourkidneys.com`) and drops the rest. Print the token in your own terminal with `ssh do02 'sudo sed -n "s/^INTAKE_TOKEN=//p" /etc/college-choice/env'`.

**Every emailed item gets a reply** once it's read, in the same thread as the forwarded email (`confirmIntake()` in `src/lib/intake.ts`). It lists what changed (to-dos say who they're for and when they're due), anything already on file that wasn't added again, and a warning when a new to-do has no due date, since those get no [reminders](#reminders). It goes out whether the item was read automatically or in a session (`apply` or `ignore`); review fixes (`amend`) send nothing. A paste is answered on the Inbox page instead.

**Scholarship links.** Email just a link, or a few (up to 6), and each one is treated as a scholarship to add (`src/lib/scholarship-links.ts`). Only links the sender typed themselves count; links inside a forwarded email are never opened. For each link: (1) if it's already an entry's page on the scholarship list, nothing is researched; (2) otherwise Claude opens it (web fetch on Anthropic's side, `SCHOLARSHIP_LINK_MODEL`, Claude Sonnet 5.5 by default) and reads the name, giver, amount, deadline, who can apply and the limits; (3) it's matched again by name and giver, and added when it's new and the page says its name, who gives it, who can apply and how much it's worth; (4) the reply has a table with a row for every link: the scholarship (giver, amount, deadline), what happened (added, already on the list, or not added and why) and how it fits the student (strong, possible or unlikely, with the reason; ones already on the list show their fit too). A page that doesn't look like a legitimate scholarship (an application fee, a bank account or SSN asked for up front, a marketing prize drawing) is not added, and the reply says so. A scholarship that isn't tied to one college goes on **every family's** list, facts only, like researched ones; one for a single college goes on the sender's list. A link that couldn't be figured out can be sent again. When items wait for a session, `./deploy/intake.sh pending` shows each item's `links` and the same rules (`linkInstructions`); answer with `add_scholarship` and `skip_link` actions.

**When something doesn't work**, the sender gets an email and the Inbox item shows why. That covers a forgery-check hold, the daily limit, skipped attachments (Word files, oversized files, too many), an email with nothing readable, a reading that failed, or one that found nothing to update. Unknown senders get nothing, so the address can't be used to send mail to strangers.

**Never double count.** Every award goes through one check, `matchAward()` in `src/lib/awards.ts`. It's used by intake reading, reviews and the manual form. Names are compared by their meaningful words, ignoring the school's name and words like "scholarship", so "Rose-Hulman Merit Scholarship" ≈ "Merit Scholar" and "Trustee's" ≈ "Trustees".

- **Same name, same yearly amount:** already recorded. It isn't added; the sender is told.
- **Different name, same money** (similar name, or same kind and amount): the same award seen again. The row is renamed to the letter's name, not added.
- **Same name, different amount:** the letter updated it. The row is updated, and the old amount stays in history.
- **A yearly amount larger than the school's whole yearly cost:** refused as "probably a multi-year total".
- **Anything else:** a new line item, named exactly as the letter names it.

The same email or file sent twice is caught before it's read (`fingerprint`: one key for the text, one per attachment). It's kept as "Already received", and the sender is emailed. Anything that turns out to be already recorded is listed in the Inbox and emailed to the sender: "nothing was counted twice".

**History.** Every change to a school, its aid and its to-dos is written to `change_log`, whether it came from an email, a paste, by hand, a review or research. Each entry has who, when and the before and after values. It's shown under **History** on the school page. Rows are never edited and survive deleted schools and awards.

**Reading the inbox.** With `ANTHROPIC_API_KEY` set and `INTAKE_AUTO` not `0`, each item is read on arrival by **Claude Haiku 5.5** (`INTAKE_MODEL` overrides it; `src/lib/intake-ai.ts`). Setting the key does *not* start automatic school research; that also needs `RESEARCH_AUTO=1`. `./deploy/intake.sh preview <id>` shows what the model would change without applying anything, which is useful to compare against a session reading before turning `INTAKE_AUTO` on. Otherwise items wait as "Waiting to be read" and are processed in a Claude Code session:

```bash
./deploy/intake.sh pending                          # waiting items, with each family's schools and open tasks
./deploy/intake.sh attachment <id> award.pdf        # download an attachment to read it
./deploy/intake.sh apply <item-id> actions.json     # IntakeActions JSON; the server validates and applies it
./deploy/intake.sh amend <item-id> actions.json     # fix an item already read (after review); logged as "fixed in review"
./deploy/intake.sh ignore <item-id> "Newsletter, nothing to update"
./deploy/intake.sh preview <item-id>                # API model's reading, not applied (needs the key)
```

`pending` also returns the reading instructions the API path uses, including lessons. Follow them, so both paths behave the same.

**Learning from each email.** The reader's instructions include *lessons* (`intake_lessons`, newest 30). Lessons come from two places. A family member can use **Something off? Teach it** under any read item. Those lessons apply to that family and show on the Inbox under "What it has learned", where they can be removed. A reviewer can also add them after checking recent readings:

```bash
./deploy/intake.sh recent                                  # the last 20 read items: email, actions, what changed
./deploy/intake.sh lesson "Rule the reader should follow"  # all families (or pass a household id)
```

Fix the data for an email that was misread on the school page, then add a lesson so the next one is right.

### Game plan and the plan guide

**Game plan → By school** (`/plan/schools`) shows every school in the student's order with the same standard steps: portal, FAFSA, CSS Profile, aid checklist, scholarships, offer, visit, program, housing, decision, and what follows a yes (`src/lib/game-plan-catalog.ts`; steps start to apply as a school moves from applied to admitted to committed). A planned step is an ordinary to-do tagged with `tasks.milestone`, so reminders, the by-date list, Home and the timeline all agree. The order, the reason for it, steps marked not needed, and notes are in `school_plans`. Only the student sets the order; a parent can while the family has no student account.

**A school's timeline** is the "Game plan" section of the school's own page (`/schools/[id]#game-plan`, also linked from each school's card on By school; `/plan/schools/[id]` redirects there). It lays that school's plan out in time: a chart and a month-by-month list of every milestone with the day to begin it, the school's hard deadlines, and the news the family is waiting on.

- **Begin dates.** Every dated step has a day to begin: `tasks.start_date` if someone set one, else the step's usual prep time back from the due date (`prep` in `game-plan-catalog.ts`). `tasks.firm` marks a deadline the school itself sets. The student gets a "time to begin" reminder on that day when the due date is still more than two weeks off (`src/lib/reminders.ts`).
- **Waiting to hear.** When the aid offer, merit aid, a scholarship decision or a housing assignment is expected, as one day or a window, each marked the school's date or an estimate (`school_plans.expects`). "It came" records the day; a window that passes with nothing is flagged as worth a call.
- **Build this plan** (`/plan/schools/[id]/walk`) takes the steps one at a time: when it's due, when to begin, who does it, whether it's a hard deadline, then what to wait for. Each answer saves on its own.
- **Looked-up dates.** `src/lib/plan-templates/` holds a school's own dates for one entering class, read from its official pages in a Claude Code session and matched to a family's school by website domain (Texas A&M, Fall 2027, is the first). Each date is `confirmed` (posted for this class), `estimated` (last year's) or `target` (the school sets none), with the page it came from. The walkthrough offers them step by step, **Use them all** puts them on the plan at once without touching what the family already set, and the timeline shows what would follow a yes ("If you say yes") before the school is committed. To add a school, copy `texas-am.ts`, fill it from the school's pages, and list it in `plan-templates.ts`. Re-check a template each fall: its dates are for one class.

**Plan guide** (`/plan/guide`) is a chat with Claude that builds the plan as they talk (`src/lib/plan-chat.ts`). It changes the plan only through a few tools, each checked and scoped to the family in `src/lib/game-plan.ts`: set a step (with its begin date and whether the deadline is the school's), add or change a to-do, note what the family is waiting to hear, save the order, record a decision, add a note. It sees a school's looked-up dates and offers them as it reaches each step. It can read a school's research and search the family's schools' `.edu` sites, studentaid.gov and collegeboard.org. It can't send email, log in anywhere, or see Finances, the family profile or special circumstances, and what a parent asks it to save is refused if it mentions family money, since the student reads the plan.

- **Transcripts.** Every message is kept in `plan_chats` / `plan_messages` and shown under **Conversations**. Parents can read all of them; the student reads only their own, and the chat tells them their parents can.
- **Recap.** Each change is queued in `plan_changes`. **Finish and send recap** emails the family what changed and what's due next; otherwise it goes after ten quiet minutes (`src/lib/plan-recap.ts`). Changes made by hand go to everyone else in the family. Each person can turn it off on Profile → **Emails** (`users.notify_plan`), and `NOTICES=0` turns it off for everyone.
- **Settings.** Needs `ANTHROPIC_API_KEY`; without it the plan still works by hand. `PLAN_MODEL` picks the model (default `claude-opus-5-6`, which needs Anthropic's standard 30-day retention), `PLAN_MONTHLY_USD` caps one family's 30-day cost (default 25), `PLAN_WEB=0` stops web search and `PLAN_CHAT=0` turns the guide off. Each call is recorded in `ai_requests` (feature `plan_chat`) with its tokens and estimated cost.

### Reminders

The server emails reminders about the student's open to-dos that have a due date: owner **Student** or **Both** (FAFSA, tracked scholarships). Parents are brought in as the date gets close (`src/lib/reminders.ts`):

| When | Who |
| --- | --- |
| the day to begin, if the due date is more than 2 weeks off | the student |
| 2 weeks and 1 week before | the student |
| 3 days and 1 day before, and the day it's due | the student and the parents |
| 1 day and 1 week overdue | the student and the parents; then it stops (the plan still shows it overdue) |

- **One email per person per day**, listing every to-do that reached a step. Checking a to-do off stops its reminders; moving its date starts over. A household without a student account sends every step to the parents. Parent-only to-dos and to-dos with no date get no reminders.
- **Sent once.** Each step for each person is recorded in `task_reminders` before its email goes out (released again if sending fails, to retry). A step that was missed, because the server was down or a to-do was added late, is caught up by sending the step the to-do is on now, never the earlier ones.
- **When.** The server checks every 15 minutes from `REMINDER_HOUR` (Central, default 16) to 9:59 p.m. `REMINDERS=0` turns it off.

### Scholarship emails

When someone puts a scholarship on the board (**+ Track** on Scholarships, or **+ Add to scholarships** on Home), everyone else in the family who has joined gets an email about it: amount, deadline, what it needs, and that its "Apply" to-do is on the game plan, worded for the student ("Logan added a scholarship for you") or a parent ("Maya is going for…"). Each person can turn these off on Profile → **Emails** (`users.notify_scholarships`, on by default).

- **One email per batch.** `src/lib/scholarship-notices.ts` waits until the person has gone two minutes without adding another, so tracking five in a row is one email, and untracking one before then sends nothing. `scholarships.tracked_by_id` / `tracked_at` record who added it; `tracked_notice_at` marks it sent (claimed before sending, released if every email fails). Adds that couldn't go out within a day are dropped.
- **When.** The server checks every minute, any hour. `NOTICES=0` turns it off. In development without `SMTP_URL` the email is printed to the server console.

```bash
./deploy/reminders.sh preview               # who would get what today; sends nothing
./deploy/reminders.sh preview 2027-01-29    # ... on another day
./deploy/reminders.sh run                   # send today's now instead of waiting for the afternoon
```

### Locking down deadlines ("needs a look")

A scholarship's deadline starts as whatever research wrote down. A check says how far to trust it (`src/lib/scholarship-check-schema.ts`): **confirmed** (the official page states it for this cycle), **estimated** (last year's date or "usually"; this cycle's isn't posted) or **unknown**. It also records the page the date came from and a short "check before applying" list of things only the family can settle, each for a parent, the student, or either.

On Scholarships, the ones being worked on (Planning or Applying) show the date's status under the due date, and a **Next up** card above the grid lists them soonest first with the steps still open (`next-up.tsx`): the viewer's own by default, everyone's on request, anything due within two weeks on top. Opening a row shows every step and, until the date is confirmed, a date box with **Lock this date**: that sets the deadline, moves the open "Apply" to-do, and goes in the change log.

**Steps close themselves where the app can see the work.** A step's `auto` says how: `date` closes when the scholarship's date is confirmed; `doc:<type>` (e.g. `doc:tax_return`) closes when a parent has shared a document of that kind. Everything else has a Done button, and shows who pressed it.

**Shared documents.** On Packets → Documents a parent can tick "Share for scholarship applications" on any document (a redacted Form 1040, say). It then shows under Next up for the whole family, and the student can download it from `/scholarships/documents/<id>`: the only route by which a student ever gets a family document, limited to shared ones, and every download is in the parents' log.

Checks come from a Claude Code session that reads each official page and writes a JSON array matching `ScholarshipCheckSchema`:

```bash
./deploy/scholarships.sh checks <household-id> checks.json   # dry run first, then for real
```

A date the family locked is never loosened back to a guess, items already ticked stay ticked when the same item comes again, and names that match nothing are listed. Research reloads (`load`) leave all of this alone.

### Logs and checks

```bash
ssh collegechoice.deploy 'sudo journalctl -u college-choice -n 100 --no-pager'
curl https://keepyourkidneys.com/api/health    # {"ok":true}
```

### Backups

`/opt/college-choice/backup.sh` (from `deploy/backup.sh`, reinstalled by every deploy) runs `pg_dump` nightly into `/var/backups/college-choice/` and keeps 14 days. Its log is `/var/log/college-choice-backup.log`. To restore a dump:

```bash
gunzip -c /var/backups/college-choice/collegechoice_DATE.sql.gz | sudo -u postgres psql -d collegechoice
```

Restore into an empty database: stop the service, then drop and recreate the `collegechoice` database owned by `collegechoice`.

### Setting it up from scratch

`./deploy/setup-server.sh` does the one-time setup and is safe to re-run. It installs Node, creates the service user and the `collegechoice` deploy user (with the key from `~/.ssh/id_ed25519_collegechoice.pub` and its sudoers rule), the database and role, and the env file (password generated on the server and never printed). It also installs the systemd unit, the nginx site (HTTP) and the backup cron. After that, run `./deploy/deploy.sh`, then `./deploy/setup-server.sh --tls` to get the certificate with `certbot --nginx`. The certificate renews through the droplet's certbot timer.
