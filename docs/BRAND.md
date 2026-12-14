# Keep Your Kidneys brand guide

The living version, with real swatches, type and components, is in the app at **/brand**. This file is the reference for anyone writing code or copy. Tokens live in `src/app/globals.css`. The shared pieces (logo, app icon, page header, date tile, date chip) are in `src/components/brand.tsx`, and the wordmark is in `src/components/ui.tsx`. Logo files for use outside the app are in `public/brand/`.

*Formerly College Choice. Rebranded 2026-12-13. The domain move to keepyourkidneys.com is separate and hasn't happened yet: the app still runs at collegechoice.orangepulley.com, and server names, database names and email addresses still say `collegechoice`.*

## The idea

**Pay for college. Keep your kidneys.** Every family hears someone say "we'll sell a kidney if we have to." Keep Your Kidneys is the promise that you won't. It turns acceptance letters, award letters and deadlines into one number per school (what's left to pay each year) and one thing to do today, so a family can close the gap and keep both.

**The name is the joke. The numbers aren't.** The name earns a smile and makes the app easy to remember. Everything after it earns trust: exact figures, sources, official names, calm dates.

**Who it's for, and what each person needs to feel:**

| Reader | What they need | So we… |
|---|---|---|
| **Student** (17–18) | Momentum, ownership, a little fun. No lectures. | Let the kidney be theirs to grin at. Lead with one next step, celebrate progress (streaks, check-offs), keep words short, work well on a phone. |
| **Parents** | Accuracy about money, and no surprises. | Stop the joke at the dollar sign. Show exact dollars with sources, keep history, never double count, keep the gap front and center. |
| **Educators** (high school counselors, admission and aid officers who may see a screen or a printout) | Professional respect for their institutions and their terms. | Assume they may never see the name. Anything that leaves the app for a school (aid appeals, letters, printouts) carries the family's name, not ours. Official school and award names exactly, correct aid terms, no hype, no rankings talk. |

**Personality:** a great college counselor with a dry sense of humor. Credible like a registrar's letter, warm like a mentor, clear like a scoreboard, and funny about once a page.

## Name

- In sentences: **Keep Your Kidneys** (title case). "Your family's plan is on Keep Your Kidneys."
- The wordmark is always lowercase: **keep your kidneys**.
- Never abbreviate it (no "KYK"), and never shorten it to "Kidneys".
- Tagline: **Pay for college. Keep your kidneys.** Short form for footers: **close the gap, keep both**.

## Logo

The mark is **a kidney in a mortarboard**: it made it to graduation, and it's still yours. College got paid for without selling anything you need.

- **Wordmark:** the mark, then "keep your **kidneys**" in Fraunces Soft Bold, lowercase, with "kidneys" in Kidney Pink. Use `<Wordmark />` (add `onDark` on a Plum or dark ground).
- **Colors:** kidney `#DD5D83` with a `#F7A9C0` shine. The cap is Plum `#4A1D45` on light grounds and Cream `#FFF4E8` on dark ones. `<LogoMark />` switches the cap automatically through the `--logo-cap` token, and `onDark` forces Cream.
- **App icon:** the mark on a Plum tile, with a slightly brighter kidney (`#F07FA2`, shine `#FFC3D5`) so it holds up on plum. Use `<LogoTile />`. The files are `src/app/icon.svg`, `src/app/favicon.ico` (16, 32, 48px) and `src/app/apple-icon.png` (180px, full bleed; iOS rounds it).
- **Files:** `public/brand/kidney-mark.svg` (light grounds), `kidney-mark-dark.svg` (dark grounds), `kidney-tile.svg` (app icon).
- **Clear space:** half the cap's width on every side. **Minimum size:** 16px. Below 24px, use the tile.
- **Don't** recolor the kidney, take off the cap, give it a face, hand it a scalpel, rotate or stretch it, add effects, or set it on a busy photo.

## Color

Mostly oat and white with aubergine ink and plum actions. Color is saved for meaning, so when something is green, red or amber it matters. Kidney Pink is the one color that's just for fun.

| Name | Token | Light | Dark | Use |
|---|---|---|---|---|
| Oat | `paper` | `#FAF5EF` | `#17111A` | The page. Warm, like good letter stock. |
| White | `surface` | `#FFFFFF` | `#211924` | Cards. |
| Rule | `line` | `#EBE0D8` | `#382C3A` | 1px borders and dividers. |
| Aubergine | `ink` | `#26182A` | `#F2EAF0` | Text. |
| Mauve | `muted` | `#6B5C6B` | `#B2A2B0` | Secondary text, later dates. |
| Plum | `brand` | `#4A1D45` | `#DFAAD6` | Buttons, links, focus, the selected tab, the cap, "this month". |
| Kidney Pink | `accent` | `#B4326C` | `#F59AB9` | The spark: the wordmark, eyebrows, streaks, and things in motion (applying, researching, worth asking). |
| Healthy Green | `good` | `#15803D` | `#5FCF86` | Money in hand, admitted, done. **Never decorative.** |
| Signal Red | `danger` | `#B42318` | `#F88A73` | The gap left to close, and overdue. **Never decorative.** |
| Deadline Amber | `warn` | `#B45309` | `#F0A457` | "This week", and heads-ups (waitlisted, a notice to read, dev mode). **Never decorative.** |

Each has a `-soft` tint for chip and callout backgrounds. Every text color passes 4.5:1 on Oat, on White and on its own tint, in light and dark.

**Pink and red are neighbors, so keep them apart in meaning.** Kidney Pink never marks a problem, and Signal Red is never used for decoration or brand moments. When in doubt, use Plum.

**Rough balance:** 60% oat and white, 25% ink and plum, 10% green, red and amber (data), 5% kidney pink.

### Dates

Dates are the heartbeat of the app, so they have their own scale. Every date also has words ("in 3 days", "2 days overdue"), so color is never the only signal.

| Step | Token | When | Looks like |
|---|---|---|---|
| Overdue | `due-overdue` (red) | before today | red strip, "2 days overdue" |
| This week | `due-week` (amber) | today to 7 days | amber strip, "in 5 days" |
| This month | `due-month` (plum) | 8 to 30 days | plum strip, "in 20 days" |
| Later | `due-later` (mauve) | over 30 days | mauve strip, "in 4 months" |
| Done | `good` | checked off | green check, struck through |
| No date | dashed outline | not set | "?" tile, "No date yet" |

- **To-dos** use the **calendar tile** (`DateTile`): month on a colored strip, the day big below it, plus `DueText`.
- **Deadlines shown as information** (application rounds, scholarship deadlines) use the **date chip** (`DueChip`). A date that has passed goes quiet (gray, struck through) instead of red, because it isn't a to-do.

## Type

| Role | Face | Size / weight | Use |
|---|---|---|---|
| Wordmark | Fraunces Soft | Bold, lowercase, tight | Only via `Wordmark`. |
| Page title | Fraunces Soft | 48px (36px on phones), Bold, tight | One per page, via `PageHeader`. |
| Section title | Fraunces | 24px Bold (20px inside cards) | Groups on a page, via `SectionTitle`. |
| Hero number | Fraunces (Soft off) | 36–48px Bold, tabular | The gap, counts, a deadline. Numbers stay crisp. |
| Eyebrow | Geist | 12px Semibold, uppercase, +0.14em | The small label above a title. Kidney Pink, or the meaning's color. |
| Item title | Geist | 17px Semibold | A to-do, a scholarship, a person. |
| Body | Geist | 16px Regular | Explanations. |
| Small / meta | Geist | 12–14px Medium | Who, what, which school. |

**Fraunces Soft** is the brand's voice: Fraunces with its Soft axis at 100 (`font-soft` utility), which rounds the serifs like a bean. It's friendly enough for the name and still bookish enough for a registrar. **Geist** is the working voice: clean and very legible on a phone. Money and counts always use tabular figures.

## Shape and space

- **Corners:** 16px cards, 12px tiles, 8px inputs and buttons, full pills for chips and the check button. Round, like the mark.
- **Borders over shadows:** cards are white on oat with a 1px Rule border. Shadows only on the selected tab.
- **Spacing:** an 8px rhythm. 32px between page sections, 24px card padding (20px for list cards), 16px between rows.
- **Touch targets:** 36px minimum (the round check is 36px).

## Icons and emoji

UI uses words and arrows (→, ↗). Emoji are for **moments**, at most one per element: 🔥 streak, 🎉 all caught up, admitted, or a gap closed, ⚠️ watch-out. Never in headings about money. No organ or medical emoji; the logo is the only kidney.

## Voice

Write like a counselor who's on your side and has a sense of humor.

- **Lead with the verb.** "Send your final transcript to Mines", not "Final transcript submission".
- **Students:** second person, short, encouraging. Celebrate done things. Never shame a missed date ("3 days overdue. Do it today and it still counts" rather than "You missed this").
- **Parents:** exact figures with where they came from. "$16,000/yr President's Scholarship (award letter, Dec 9)".
- **Educators:** official names exactly as the school writes them ("Rose-Hulman Merit Scholar", "Texas A&M College of Engineering"). Use "cost of attendance", "merit aid", "need-based aid", and "gap" (explained once).
- **Never:** "dream school", "safety school", ALL CAPS urgency, exclamation-point stacks, or guessing a number without saying it's an estimate.

| Do | Don't |
|---|---|
| "If you do nothing else today, do this." | "URGENT: Complete tasks now!!!" |
| "$26,840/yr left to close at UTSA." | "UTSA is basically free!" |
| "All caught up. 🎉" | "No tasks found." |
| "2 days overdue. Today still works." | "You missed the deadline." |

### Where the kidney joke goes

- **Once a screen, at most,** and only in brand moments: the logo, sign-in, empty states, the footer, and the celebration when a gap closes.
- **Never near a hard number:** not on a gap, a deadline, an overdue to-do, or a family's finances.
- **Never in front of a school:** aid appeals, letters and printouts carry the family's name only.
- **The joke is on the price of college,** never on the family, their health, or anyone who's struggling.

| Funny here | Not here |
|---|---|
| Sign-in: "College, paid for. Kidneys, intact." | On the gap: "$26,840 left. Start a kidney fund." |
| "Gap closed at Trinity. Keep both. 🎉" | Overdue: "Your kidney is on the line." |
| Footer: "close the gap, keep both" | In an aid appeal, or anything a school will read |
