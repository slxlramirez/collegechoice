import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { todayIso } from "@/lib/format";
import { Badge, Button, Card, Wordmark } from "@/components/ui";
import { DateTile, DueChip, DueText, Eyebrow, LOGO, LogoMark, LogoTile, PageHeader, SectionTitle } from "@/components/brand";

export const metadata = { title: "Brand guide · Keep Your Kidneys" };

/** YYYY-MM-DD n days from today, for live date samples. */
function inDays(n: number): string {
  const d = new Date(`${todayIso()}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}

const COLORS: { name: string; token: string; light: string; dark: string; swatch: string; use: string }[] = [
  { name: "Oat", token: "paper", light: "#FAF5EF", dark: "#17111A", swatch: "bg-paper", use: "The page. Warm, like good letter stock." },
  { name: "White", token: "surface", light: "#FFFFFF", dark: "#211924", swatch: "bg-surface", use: "Cards." },
  { name: "Aubergine", token: "ink", light: "#26182A", dark: "#F2EAF0", swatch: "bg-ink", use: "Text." },
  { name: "Mauve", token: "muted", light: "#6B5C6B", dark: "#B2A2B0", swatch: "bg-muted", use: "Secondary text, later dates." },
  { name: "Plum", token: "brand", light: "#4A1D45", dark: "#DFAAD6", swatch: "bg-brand", use: "Buttons, links, focus, the cap, this month." },
  { name: "Kidney Pink", token: "accent", light: "#B4326C", dark: "#F59AB9", swatch: "bg-accent", use: "The spark: wordmark, eyebrows, streaks, things in motion." },
  { name: "Healthy Green", token: "good", light: "#15803D", dark: "#5FCF86", swatch: "bg-good", use: "Money in hand, admitted, done. Never decorative." },
  { name: "Signal Red", token: "danger", light: "#B42318", dark: "#F88A73", swatch: "bg-danger", use: "The gap left to close, overdue. Never decorative." },
  { name: "Deadline Amber", token: "warn", light: "#B45309", dark: "#F0A457", swatch: "bg-warn", use: "This week, and heads-ups. Never decorative." },
];

const VOICE: [string, string][] = [
  ["If you do nothing else today, do this.", "URGENT: Complete tasks now!!!"],
  ["$26,840/yr left to close at UTSA.", "UTSA is basically free!"],
  ["All caught up. 🎉", "No tasks found."],
  ["2 days overdue. Today still works.", "You missed the deadline."],
  ["Rose-Hulman Merit Scholar award", "RHIT merit $$"],
];

const JOKES: [string, string][] = [
  ["Login: “College, paid for. Kidneys, intact.”", "On the gap: “$26,840 left. Start a kidney fund.”"],
  ["Gap closed at Trinity. Keep both. 🎉", "Overdue: “Your kidney is on the line.”"],
  ["Footer: “close the gap, keep both”", "In an aid appeal, or anything a school will read"],
];

function Block({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-line pt-8">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-1 mb-5 font-display font-soft text-3xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

export default async function BrandPage() {
  await requireUser();
  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Brand guide"
        title="Pay for college. Keep your kidneys."
        lede="How Keep Your Kidneys looks and sounds. The name gets the smile; everything after it earns the trust. Everything here is live, drawn with the same tokens and components as the app."
      />

      <Block id="idea" eyebrow="01 · The idea" title="The name is the joke. The numbers aren't.">
        <Card className="mb-4 max-w-3xl">
          <p className="text-muted">
            Every family hears it: <em>&ldquo;we&apos;ll sell a kidney if we have to.&rdquo;</em> Keep Your Kidneys is the promise that you won&apos;t.
            It turns acceptance letters, award letters and deadlines into <strong className="text-ink">one number per school</strong> (what&apos;s
            left to pay each year) and <strong className="text-ink">one thing to do today</strong>, so a family can close the gap and keep both.
          </p>
        </Card>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { who: "Students", need: "Momentum, ownership, a little fun.", so: "The kidney is theirs to grin at. One next step, check-offs celebrated, short words, great on a phone." },
            { who: "Parents", need: "Accuracy about money, no surprises.", so: "The joke stops at the dollar sign. Exact figures with sources, history kept, the gap up front." },
            { who: "Educators", need: "Respect for their institutions and terms.", so: "They may never see the name. Anything that leaves for a school carries the family's name, not ours." },
          ].map((a) => (
            <Card key={a.who}>
              <p className="font-display font-soft text-2xl font-bold">{a.who}</p>
              <p className="mt-2 text-sm font-semibold">{a.need}</p>
              <p className="mt-1 text-sm text-muted">{a.so}</p>
            </Card>
          ))}
        </div>
        <p className="mt-4 max-w-3xl text-muted">
          <strong className="text-ink">Personality:</strong> a great college counselor with a dry sense of humor. Credible like a registrar&apos;s
          letter, warm like a mentor, clear like a scoreboard, and funny about once a page.
        </p>
      </Block>

      <Block id="logo" eyebrow="02 · Logo" title="A kidney that made it to graduation">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
          <Card className="flex flex-col items-center justify-center gap-6 py-10">
            <LogoMark className="h-32 w-32" title="Keep Your Kidneys" />
            <Wordmark className="text-4xl" />
          </Card>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 flex items-center justify-center rounded-2xl p-8" style={{ background: LOGO.plum }}>
              <Wordmark onDark className="text-3xl" />
            </div>
            <div className="flex items-end justify-center gap-4 rounded-2xl border border-line bg-surface p-6">
              <LogoTile className="h-16 w-16" title="App icon" />
              <LogoTile className="h-8 w-8" />
              <LogoTile className="h-4 w-4" />
            </div>
            <div className="flex items-end justify-center gap-4 rounded-2xl border border-line bg-paper p-6">
              <LogoMark className="h-16 w-16" />
              <LogoMark className="h-8 w-8" />
              <LogoMark className="h-5 w-5" />
            </div>
            <ul className="col-span-2 space-y-1.5 text-sm text-muted">
              <li>
                <strong className="text-ink">The meaning:</strong> it graduated, and it&apos;s still yours. College got paid for without selling anything
                you need.
              </li>
              <li>
                <strong className="text-ink">Wordmark:</strong> always lowercase, &ldquo;keep your <span className="text-accent">kidneys</span>&rdquo; in
                Fraunces Soft Bold. In sentences it&apos;s Keep Your Kidneys. Never KYK.
              </li>
              <li>
                <strong className="text-ink">Colors:</strong> kidney {LOGO.kidney} with a {LOGO.shine} shine. The cap is Plum {LOGO.plum} on light grounds
                and Cream {LOGO.cream} on dark ones. The app icon sits on a Plum tile.
              </li>
              <li>
                <strong className="text-ink">Clear space</strong> of half the cap&apos;s width all around; 16px minimum (use the tile below 24px).
              </li>
              <li>
                <strong className="text-ink">Don&apos;t</strong> recolor the kidney, take off the cap, give it a face or a scalpel, rotate or stretch it, or
                set it on a busy photo.
              </li>
            </ul>
          </div>
        </div>
      </Block>

      <Block id="color" eyebrow="03 · Color" title="Oat and plum, with color saved for meaning">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLORS.map((c) => (
            <div key={c.token} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className={`h-20 ${c.swatch} ${c.token === "surface" || c.token === "paper" ? "border-b border-line" : ""}`} />
              <div className="p-3">
                <p className="font-semibold">{c.name}</p>
                <p className="font-mono text-xs text-muted">
                  {c.token} · {c.light} / {c.dark}
                </p>
                <p className="mt-1 text-xs text-muted">{c.use}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex h-4 overflow-hidden rounded-full" role="img" aria-label="Balance: 60% oat and white, 25% ink and plum, 10% green, red and amber, 5% kidney pink">
          <div className="w-[60%] bg-paper ring-1 ring-inset ring-line" />
          <div className="w-[25%] bg-brand" />
          <div className="w-[4%] bg-good" />
          <div className="w-[3%] bg-danger" />
          <div className="w-[3%] bg-warn" />
          <div className="w-[5%] bg-accent" />
        </div>
        <p className="mt-2 text-sm text-muted">
          Rough balance: 60% oat and white, 25% ink and plum, 10% green, red and amber for data, 5% kidney pink. Every text color passes 4.5:1 on
          both Oat and White, in light and dark.
        </p>
      </Block>

      <Block id="dates" eyebrow="04 · Dates" title="Every date in color, and in words">
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <Card>
            <div className="flex flex-wrap gap-5">
              {[
                { d: inDays(-2), label: "Overdue", done: false },
                { d: inDays(3), label: "This week", done: false },
                { d: inDays(19), label: "This month", done: false },
                { d: inDays(75), label: "Later", done: false },
                { d: inDays(-5), label: "Done", done: true },
                { d: null, label: "No date", done: false },
              ].map((x) => (
                <div key={x.label} className="flex flex-col items-center gap-2 text-center">
                  <DateTile date={x.d} done={x.done} size="lg" />
                  <p className="text-xs font-semibold">{x.label}</p>
                  <DueText date={x.d} done={x.done} className="text-xs" />
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm text-muted">
              <strong className="text-ink">To-dos</strong> get the calendar tile: the month on a strip in the date&apos;s color, the day big below it.
              Words always ride along, so color is never the only signal.
            </p>
          </Card>
          <Card>
            <p className="font-semibold">Deadlines as information</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <DueChip date={inDays(2)} />
              <DueChip date={inDays(12)} />
              <DueChip date={inDays(80)} />
              <DueChip date={inDays(-30)} />
            </div>
            <p className="mt-3 text-sm text-muted">
              Application rounds and scholarship deadlines use the chip. A date that has passed goes quiet instead of red, because it isn&apos;t
              a to-do.
            </p>
          </Card>
        </div>
      </Block>

      <Block id="type" eyebrow="05 · Type" title="Fraunces Soft speaks; Geist works">
        <Card className="space-y-6">
          <div>
            <Eyebrow className="text-muted">Wordmark · Fraunces Soft Bold, lowercase</Eyebrow>
            <Wordmark className="text-3xl" />
          </div>
          <div>
            <Eyebrow className="text-muted">Page title · Fraunces Soft Bold 48</Eyebrow>
            <p className="font-display font-soft text-5xl font-bold leading-[1.05] tracking-tight">Game plan</p>
          </div>
          <div>
            <Eyebrow className="text-muted">Section title · Fraunces Bold 24</Eyebrow>
            <p className="font-display text-2xl font-bold tracking-tight">This week</p>
          </div>
          <div>
            <Eyebrow className="text-muted">Hero number · Fraunces Bold, tabular, never soft</Eyebrow>
            <p className="font-display text-5xl font-bold tabular-nums text-danger">$26,840</p>
          </div>
          <div>
            <Eyebrow className="text-muted">Eyebrow · Geist Semibold 12, uppercase</Eyebrow>
            <Eyebrow>If you do nothing else today, do this</Eyebrow>
          </div>
          <div>
            <Eyebrow className="text-muted">Item title · Geist Semibold 17</Eyebrow>
            <p className="text-[17px] font-semibold">Submit the CSS Profile for Trinity</p>
          </div>
          <div>
            <Eyebrow className="text-muted">Body · Geist Regular 16</Eyebrow>
            <p className="max-w-2xl">
              Fraunces with its Soft axis turned up has round, bean-like serifs: friendly enough for the name, still bookish enough for a
              registrar. Numbers stay crisp (Soft off). Geist is the working voice, clean and very legible on a phone.
            </p>
          </div>
        </Card>
      </Block>

      <Block id="parts" eyebrow="06 · Building blocks" title="Shape, space and parts">
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button>Go do it →</Button>
              <Button variant="secondary">✓ Done</Button>
              <Button variant="ghost">Cancel</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="good">Admitted</Badge>
              <Badge tone="accent">🔥 4-day streak</Badge>
              <Badge tone="danger">Gap $26,840/yr</Badge>
              <Badge>Student</Badge>
            </div>
            <SectionTitle count={3} tone="text-due-week">
              This week
            </SectionTitle>
          </Card>
          <Card>
            <ul className="space-y-2 text-sm text-muted">
              <li>
                <strong className="text-ink">Corners:</strong> 16px cards, 12px tiles, 8px buttons and inputs, full pills for chips and the check. Round,
                like the mark.
              </li>
              <li>
                <strong className="text-ink">Borders over shadows:</strong> white cards on oat with a 1px rule.
              </li>
              <li>
                <strong className="text-ink">Spacing:</strong> an 8px rhythm; 32px between page sections, 24px inside cards.
              </li>
              <li>
                <strong className="text-ink">Touch:</strong> 36px minimum targets.
              </li>
              <li>
                <strong className="text-ink">Emoji</strong> are for moments, one per element at most: 🔥 streak, 🎉 caught up, admitted or a gap
                closed, ⚠️ watch-out. Never in headings about money. No organ emoji.
              </li>
            </ul>
          </Card>
        </div>
      </Block>

      <Block id="voice" eyebrow="07 · Voice" title="A counselor who's on your side, and a little funny">
        <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
          <ul className="space-y-2 text-sm">
            <li>
              <strong>Lead with the verb.</strong> <span className="text-muted">&ldquo;Send your final transcript to Mines.&rdquo;</span>
            </li>
            <li>
              <strong>Students:</strong> <span className="text-muted">short, second person, encouraging; celebrate done things; never shame.</span>
            </li>
            <li>
              <strong>Parents:</strong> <span className="text-muted">exact figures, and where they came from.</span>
            </li>
            <li>
              <strong>Educators:</strong> <span className="text-muted">official names exactly; cost of attendance, merit aid, need-based aid.</span>
            </li>
            <li>
              <strong>Never:</strong> <span className="text-muted">&ldquo;dream school&rdquo;, &ldquo;safety school&rdquo;, ALL CAPS, stacked exclamation points, unlabeled estimates.</span>
            </li>
          </ul>
          <Card padded={false} className="overflow-hidden">
            <div className="grid grid-cols-2 border-b border-line text-xs font-semibold uppercase tracking-[0.14em]">
              <p className="px-4 py-2 text-good">Do</p>
              <p className="px-4 py-2 text-danger">Don&apos;t</p>
            </div>
            {VOICE.map(([d, n]) => (
              <div key={d} className="grid grid-cols-2 border-b border-line text-sm last:border-0">
                <p className="px-4 py-2.5">{d}</p>
                <p className="px-4 py-2.5 text-muted line-through decoration-danger/50">{n}</p>
              </div>
            ))}
          </Card>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-[1fr_1.2fr]">
          <div className="text-sm">
            <p className="font-display font-soft text-xl font-bold">Where the kidney joke goes</p>
            <ul className="mt-2 space-y-2 text-muted">
              <li>
                <strong className="text-ink">Once a screen, at most,</strong> and only in brand moments: the logo, sign-in, empty states, the footer,
                and the celebration when a gap closes.
              </li>
              <li>
                <strong className="text-ink">Never near a hard number:</strong> not on a gap, a deadline, an overdue to-do, or a family&apos;s finances.
              </li>
              <li>
                <strong className="text-ink">Never in front of a school:</strong> aid appeals, letters and printouts carry the family&apos;s name only.
              </li>
              <li>
                <strong className="text-ink">The joke is on the price of college,</strong> never on the family, their health, or anyone who&apos;s
                struggling.
              </li>
            </ul>
          </div>
          <Card padded={false} className="overflow-hidden">
            <div className="grid grid-cols-2 border-b border-line text-xs font-semibold uppercase tracking-[0.14em]">
              <p className="px-4 py-2 text-good">Funny here</p>
              <p className="px-4 py-2 text-danger">Not here</p>
            </div>
            {JOKES.map(([d, n]) => (
              <div key={d} className="grid grid-cols-2 border-b border-line text-sm last:border-0">
                <p className="px-4 py-2.5">{d}</p>
                <p className="px-4 py-2.5 text-muted line-through decoration-danger/50">{n}</p>
              </div>
            ))}
          </Card>
        </div>
      </Block>
    </div>
  );
}
