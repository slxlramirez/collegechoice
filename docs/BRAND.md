# College Choice brand guide

The living version, with real swatches, type and components, is in the app at **/brand**. This file is the reference for anyone writing code or copy. Tokens live in `src/app/globals.css`, and the shared pieces (logo, page header, date tile, date chip) in `src/components/brand.tsx`.

## The idea

**Close the gap, together.** College Choice helps one family pick a college and pay for it. It turns acceptance letters, award letters and deadlines into one number per school (what's left to pay each year) and one thing to do today.

**Who it's for, and what each person needs to feel:**

| Reader | What they need | So we… |
|---|---|---|
| **Student** (17–18) | Momentum, ownership, a little fun. No lectures. | Lead with one next step, celebrate progress (streaks, check-offs), keep words short, work well on a phone. |
| **Parents** | Accuracy about money, and no surprises. | Show exact dollars with sources, keep history, never double count, keep the gap front and center. |
| **Educators** (high school counselors, admission and aid officers who may see a screen or a printout) | Professional respect for their institutions and their terms. | Use official school and award names exactly, correct terms (cost of attendance, merit vs need-based aid, FAFSA, CSS Profile), no hype, no rankings talk. |

**Personality:** a great college counselor with a coach's energy. Credible like a registrar's letter, warm like a mentor, clear like a scoreboard.

## Logo

The mark is a **C that opens into a rising check**: the choice gets made, and things go up from there. It sits on a navy tile with rounded corners.

- **Wordmark:** the mark, then "College **Choice**" in Fraunces Bold, with "Choice" in Pennant Amber.
- **Logo colors are fixed** and don't change in dark mode: Navy `#1E3A5F` tile, Ivory `#F6F4EF` C, Pennant Gold `#F2A541` check. (Pennant Gold is Pennant Amber lightened so it reads on navy.)
- **Clear space:** at least the width of the check's stroke on every side. **Minimum size:** 16px (the favicon is `src/app/icon.svg`).
- **Don't** recolor it, drop the tile, rotate it, stretch it, add effects, or set it on a busy photo.

## Color

Mostly ivory and white with navy ink. Color is saved for meaning, so when something is green or red it matters.

| Name | Token | Light | Dark | Use |
|---|---|---|---|---|
| Ivory | `paper` | `#F6F4EF` | `#12161C` | The page. Feels like good letter stock. |
| White | `surface` | `#FFFFFF` | `#1A2029` | Cards. |
| Rule | `line` | `#E4DFD4` | `#2B3440` | 1px borders and dividers. |
| Ink | `ink` | `#1C2430` | `#E8EAEE` | Text. |
| Slate | `muted` | `#5F6B7A` | `#9AA4B2` | Secondary text. |
| Collegiate Navy | `brand` | `#1E3A5F` | `#8FB4E3` | Buttons, links, focus, the selected tab. |
| Pennant Amber | `accent` | `#B45309` | `#F0A457` | The spark: the wordmark, eyebrows, streaks, and "this week". |
| Quad Green | `good` | `#15803D` | `#5FCF86` | Money in hand, admitted, done. **Never decorative.** |
| Signal Red | `danger` | `#B42318` | `#F2877D` | The gap left to close, and overdue. **Never decorative.** |

Each has a `-soft` tint for chip and callout backgrounds; the text color on its own tint stays at 4.5:1 or better.

**Rough balance:** 60% ivory and white, 25% ink and navy, 10% green and red (data), 5% amber.

### Dates

Dates are the heartbeat of the app, so they have their own scale. Every date also has words ("in 3 days", "2 days overdue"), so color is never the only signal.

| Step | Token | When | Looks like |
|---|---|---|---|
| Overdue | `due-overdue` (red) | before today | red strip, "2 days overdue" |
| This week | `due-week` (amber) | today to 7 days | amber strip, "in 5 days" |
| This month | `due-month` (navy) | 8 to 30 days | navy strip, "in 20 days" |
| Later | `due-later` (slate) | over 30 days | slate strip, "in 4 months" |
| Done | `good` | checked off | green check, struck through |
| No date | dashed outline | not set | "?" tile, "No date yet" |

- **To-dos** use the **calendar tile** (`DateTile`): month on a colored strip, the day big below it, plus `DueText`.
- **Deadlines shown as information** (application rounds, scholarship deadlines) use the **date chip** (`DueChip`). A date that has passed goes quiet (gray, struck through) instead of red, because it isn't a to-do.

## Type

| Role | Face | Size / weight | Use |
|---|---|---|---|
| Page title | Fraunces | 48px (36px on phones), Bold, tight | One per page, via `PageHeader`. |
| Section title | Fraunces | 24px Bold (20px inside cards) | Groups on a page, via `SectionTitle`. |
| Hero number | Fraunces | 36–48px Bold, tabular | The gap, counts, a deadline. |
| Eyebrow | Geist | 12px Semibold, uppercase, +0.14em | The small label above a title. Amber, or the meaning's color. |
| Item title | Geist | 17px Semibold | A to-do, a scholarship, a person. |
| Body | Geist | 16px Regular | Explanations. |
| Small / meta | Geist | 12–14px Medium | Who, what, which school. |

**Fraunces** is the institution's voice: a soft, warm serif with collegiate heritage that still feels current to a teenager. **Geist** is the working voice: clean and very legible on a phone. Money and counts always use tabular figures.

## Shape and space

- **Corners:** 16px cards, 12px tiles, 8px inputs and buttons, full pills for chips and the check button.
- **Borders over shadows:** cards are white on ivory with a 1px Rule border. Shadows only on the selected tab.
- **Spacing:** an 8px rhythm. 32px between page sections, 24px card padding (20px for list cards), 16px between rows.
- **Touch targets:** 36px minimum (the round check is 36px).

## Icons and emoji

UI uses words and arrows (→, ↗). Emoji are for **moments**, at most one per element: 🔥 streak, 🎉 all caught up or admitted, ⚠️ watch-out. Never in headings about money.

## Voice

Write like a counselor who's on your side.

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
