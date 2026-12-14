import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { todayIso } from "@/lib/format";
import { Badge, Button, Card, Wordmark } from "@/components/ui";
import { DateTile, DueChip, DueText, Eyebrow, LOGO, LogoMark, PageHeader, SectionTitle } from "@/components/brand";

export const metadata = { title: "Brand guide · College Choice" };

/** YYYY-MM-DD n days from today, for live date samples. */
function inDays(n: number): string {
  const d = new Date(`${todayIso()}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}

const COLORS: { name: string; token: string; light: string; dark: string; swatch: string; use: string }[] = [
  { name: "Ivory", token: "paper", light: "#F6F4EF", dark: "#12161C", swatch: "bg-paper", use: "The page. Feels like good letter stock." },
  { name: "White", token: "surface", light: "#FFFFFF", dark: "#1A2029", swatch: "bg-surface", use: "Cards." },
  { name: "Ink", token: "ink", light: "#1C2430", dark: "#E8EAEE", swatch: "bg-ink", use: "Text." },
  { name: "Slate", token: "muted", light: "#5F6B7A", dark: "#9AA4B2", swatch: "bg-muted", use: "Secondary text, later dates." },
  { name: "Collegiate Navy", token: "brand", light: "#1E3A5F", dark: "#8FB4E3", swatch: "bg-brand", use: "Buttons, links, focus, this month." },
  { name: "Pennant Amber", token: "accent", light: "#B45309", dark: "#F0A457", swatch: "bg-accent", use: "The spark: wordmark, eyebrows, streaks, this week." },
  { name: "Quad Green", token: "good", light: "#15803D", dark: "#5FCF86", swatch: "bg-good", use: "Money in hand, admitted, done. Never decorative." },
  { name: "Signal Red", token: "danger", light: "#B42318", dark: "#F2877D", swatch: "bg-danger", use: "The gap left to close, overdue. Never decorative." },
];

const VOICE: [string, string][] = [
  ["If you do nothing else today, do this.", "URGENT: Complete tasks now!!!"],
  ["$26,840/yr left to close at UTSA.", "UTSA is basically free!"],
  ["All caught up. 🎉", "No tasks found."],
  ["2 days overdue. Today still works.", "You missed the deadline."],
  ["Rose-Hulman Merit Scholar award", "RHIT merit $$"],
];

function Block({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-line pt-8">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-1 mb-5 font-display text-3xl font-bold tracking-tight">{title}</h2>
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
        title="Close the gap, together."
        lede="How College Choice looks and sounds. Credible enough for a counselor's office, warm and quick enough for a senior on a phone. Everything here is live: it's drawn with the same tokens and components as the app."
      />

      <Block id="idea" eyebrow="01 · The idea" title="Who we're talking to">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { who: "Students", need: "Momentum, ownership, a little fun.", so: "One next step, celebrate check-offs, short words, great on a phone." },
            { who: "Parents", need: "Accuracy about money, no surprises.", so: "Exact dollars with sources, history kept, never double counted, the gap up front." },
            { who: "Educators", need: "Respect for their institutions and terms.", so: "Official school and award names, correct aid terms, no hype, no rankings talk." },
          ].map((a) => (
            <Card key={a.who}>
              <p className="font-display text-2xl font-bold">{a.who}</p>
              <p className="mt-2 text-sm font-semibold">{a.need}</p>
              <p className="mt-1 text-sm text-muted">{a.so}</p>
            </Card>
          ))}
        </div>
        <p className="mt-4 max-w-3xl text-muted">
          <strong className="text-ink">Personality:</strong> a great college counselor with a coach&apos;s energy. Credible like a registrar&apos;s letter,
          warm like a mentor, clear like a scoreboard.
        </p>
      </Block>

      <Block id="logo" eyebrow="02 · Logo" title="A C that opens into a rising check">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
          <Card className="flex flex-col items-center justify-center gap-6 py-10">
            <LogoMark className="h-28 w-28" title="College Choice" />
            <Wordmark className="text-4xl" />
          </Card>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center justify-center rounded-2xl p-8" style={{ background: LOGO.navy }}>
              <span className="inline-flex items-center gap-3 font-display text-2xl font-bold" style={{ color: LOGO.ivory }}>
                <LogoMark className="h-10 w-10" /> College <span style={{ color: LOGO.gold }}>Choice</span>
              </span>
            </div>
            <div className="flex items-end justify-center gap-4 rounded-2xl border border-line bg-surface p-8">
              <LogoMark className="h-16 w-16" />
              <LogoMark className="h-8 w-8" />
              <LogoMark className="h-4 w-4" />
            </div>
            <ul className="col-span-2 space-y-1.5 text-sm text-muted">
              <li>
                <strong className="text-ink">The meaning:</strong> the choice gets made, and things go up from there.
              </li>
              <li>
                <strong className="text-ink">Fixed colors</strong> in light and dark: Navy {LOGO.navy}, Ivory {LOGO.ivory}, Pennant Gold {LOGO.gold}.
              </li>
              <li>
                <strong className="text-ink">Clear space</strong> of one check-stroke width all around; 16px minimum.
              </li>
              <li>
                <strong className="text-ink">Don&apos;t</strong> recolor, drop the tile, rotate, stretch, add effects, or set it on a busy photo.
              </li>
            </ul>
          </div>
        </div>
      </Block>

      <Block id="color" eyebrow="03 · Color" title="Ivory and navy, with color saved for meaning">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
        <div className="mt-4 flex h-4 overflow-hidden rounded-full" role="img" aria-label="Balance: 60% ivory and white, 25% ink and navy, 10% green and red, 5% amber">
          <div className="w-[60%] bg-paper ring-1 ring-inset ring-line" />
          <div className="w-[25%] bg-brand" />
          <div className="w-[5%] bg-good" />
          <div className="w-[5%] bg-danger" />
          <div className="w-[5%] bg-accent" />
        </div>
        <p className="mt-2 text-sm text-muted">Rough balance: 60% ivory and white, 25% ink and navy, 10% green and red for data, 5% amber.</p>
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

      <Block id="type" eyebrow="05 · Type" title="Fraunces speaks; Geist works">
        <Card className="space-y-6">
          <div>
            <Eyebrow className="text-muted">Page title · Fraunces Bold 48</Eyebrow>
            <p className="font-display text-5xl font-bold leading-[1.05] tracking-tight">Game plan</p>
          </div>
          <div>
            <Eyebrow className="text-muted">Section title · Fraunces Bold 24</Eyebrow>
            <p className="font-display text-2xl font-bold tracking-tight">This week</p>
          </div>
          <div>
            <Eyebrow className="text-muted">Hero number · Fraunces Bold, tabular</Eyebrow>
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
              Fraunces is the institution&apos;s voice: a soft, warm serif with collegiate roots that still feels current to a teenager. Geist is the
              working voice, clean and very legible on a phone.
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
                <strong className="text-ink">Corners:</strong> 16px cards, 12px tiles, 8px buttons and inputs, full pills for chips and the check.
              </li>
              <li>
                <strong className="text-ink">Borders over shadows:</strong> white cards on ivory with a 1px rule.
              </li>
              <li>
                <strong className="text-ink">Spacing:</strong> an 8px rhythm; 32px between page sections, 24px inside cards.
              </li>
              <li>
                <strong className="text-ink">Touch:</strong> 36px minimum targets.
              </li>
              <li>
                <strong className="text-ink">Emoji</strong> are for moments, one per element at most: 🔥 streak, 🎉 caught up or admitted, ⚠️
                watch-out. Never in headings about money.
              </li>
            </ul>
          </Card>
        </div>
      </Block>

      <Block id="voice" eyebrow="07 · Voice" title="A counselor who's on your side">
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
      </Block>
    </div>
  );
}
