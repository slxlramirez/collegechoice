import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { loadRoadmap, type JourneyEntry, type Roadmap } from "@/lib/roadmap-data";
import { KIND_STYLE } from "@/lib/timeline";
import { TZ, daysBetween, phaseState, type Mark, type Phase } from "@/lib/roadmap";
import { relativeDue } from "@/lib/urgency";
import { Card } from "@/components/ui";
import { DueText, LogoTile, PageHeader, SectionTitle } from "@/components/brand";
import { SchoolMark } from "../schools/tabs";
import { toggleTask } from "../schools/actions";
import { RoadmapChart } from "./roadmap-chart";
import { markLook } from "./marks";

export const metadata = { title: "Timeline · Keep Your Kidneys" };

/** Milestones shown right above today; the rest of the journey folds away above them. */
const RECENT = 4;

const short = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const monthOf = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
const dayOf = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const time = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

function dayLabel(iso: string, today: string): { main: string; sub: string } {
  const d = new Date(`${iso}T12:00:00Z`);
  const weekday = d.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
  const diff = daysBetween(today, iso);
  const main = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : short(iso);
  return { main, sub: diff >= -1 && diff <= 1 ? `${weekday}, ${short(iso)}` : weekday };
}

const SOURCE: Record<string, string> = {
  email: "from an email",
  paste: "from a pasted email",
  research: "from school research",
  review: "corrected in review",
};

export default async function TimelinePage({ searchParams }: PageProps<"/timeline">) {
  const me = await requireUser();
  const sp = await searchParams;
  const showAll = sp.show === "all";
  const map = await loadRoadmap(me);
  const { today, members, decisionDay } = map;

  const who = typeof sp.who === "string" && members.some((m) => m.id === sp.who) ? sp.who : null;
  const whoRole = who ? members.find((m) => m.id === who)!.role : null;
  // a person's view: what they did, and the to-dos that are theirs (or shared)
  const theirs = (m: Mark) => !whoRole || !m.owner || m.owner === "both" || m.owner === whoRole;

  const past = map.journey.filter((e) => (showAll || e.c.milestone) && (!who || e.r.userId === who));
  const earlier = past.slice(0, Math.max(0, past.length - RECENT));
  const recent = past.slice(-RECENT);

  const ahead = map.ahead.filter(theirs);
  const overdue = ahead.filter((m) => m.state === "overdue");
  const toDecisionDay = ahead.filter((m) => m.state !== "overdue" && m.date <= decisionDay);
  const afterDecisionDay = ahead.filter((m) => m.state !== "overdue" && m.date > decisionDay);
  const undated = map.undated.filter(theirs);

  const daysLeft = Math.max(0, daysBetween(today, decisionDay));
  const span = Math.max(1, daysBetween(map.startedOn, decisionDay));
  const dayN = Math.max(1, daysBetween(map.startedOn, today) + 1);
  const elapsed = Math.min(1, (dayN - 1) / span);

  const href = (p: { show?: string | null; who?: string | null }) => {
    const q = new URLSearchParams();
    const s = p.show === undefined ? (showAll ? "all" : null) : p.show;
    const w = p.who === undefined ? who : p.who;
    if (s) q.set("show", s);
    if (w) q.set("who", w);
    const qs = q.toString();
    return qs ? `/timeline?${qs}#road` : "/timeline#road";
  };
  const pill = (on: boolean) => `rounded-lg px-3 py-1.5 font-semibold ${on ? "bg-brand text-brand-ink" : "text-muted hover:text-ink"}`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="From day one to Decision Day"
        title="Timeline"
        lede="What the family has done, where you are today, and the road from here to May 1: each school's deadlines and decisions, aid dates, scholarships and to-dos."
        aside={
          <Card className="w-full shrink-0 !p-5 sm:w-64">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">Decision Day · May 1</p>
            <p className="mt-1 font-display text-5xl font-bold tabular-nums">
              {daysLeft}
              <span className="ml-1.5 font-sans text-base font-semibold text-muted">days</span>
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper" role="img" aria-label={`${Math.round(elapsed * 100)}% of the way from your first day to Decision Day`}>
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(3, elapsed * 100)}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-muted tabular-nums">
              Day {dayN} of {span + 1} · started {short(map.startedOn)}
            </p>
          </Card>
        }
      />

      <PhaseRail map={map} />

      <RoadmapChart map={map} aheadCount={map.ahead.filter((m) => m.date <= decisionDay).length} />

      <section id="road" className="scroll-mt-6">
        <SectionTitle>The road</SectionTitle>
        <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1">
            <Link href={href({ show: null })} className={pill(!showAll)}>
              Milestones
            </Link>
            <Link href={href({ show: "all" })} className={pill(showAll)}>
              Everything
            </Link>
          </div>
          {members.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted">Who:</span>
              <Link href={href({ who: null })} className={`rounded-full border px-3 py-1 font-medium ${!who ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink"}`}>
                Everyone
              </Link>
              {members.map((m) => (
                <Link
                  key={m.id}
                  href={href({ who: m.id })}
                  className={`rounded-full border px-3 py-1 font-medium ${who === m.id ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
                >
                  {m.id === me.id ? "You" : (m.name ?? "").split(" ")[0] || "Unnamed"}
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* behind you */}
        <Marker tone="muted" label="Day 1" detail={`${dayLabel(map.startedOn, today).sub}, ${short(map.startedOn)}: the family started here`} />
        {earlier.length > 0 && (
          <details className="group/journey mb-2">
            <summary className="mb-4 ml-[0.4rem] cursor-pointer list-none pl-7 text-sm font-medium text-brand hover:underline sm:ml-[9.9rem]">
              <span className="group-open/journey:hidden">Show the whole journey: {earlier.length} earlier</span>
              <span className="hidden group-open/journey:inline">Hide the earlier journey</span>
            </summary>
            <JourneyDays entries={earlier} today={today} me={me.id} members={members} />
          </details>
        )}
        {past.length === 0 ? (
          <p className="mb-6 ml-[0.4rem] pl-7 text-sm text-muted sm:ml-[9.9rem]">
            {map.journey.length ? (
              <>
                No milestones yet{who ? " for this person" : ""}.{" "}
                <Link href={href({ show: "all" })} className="font-medium text-brand hover:underline">
                  See everything
                </Link>
              </>
            ) : (
              <>
                Nothing done yet. Check off something on the{" "}
                <Link href="/plan" className="font-medium text-brand hover:underline">
                  Game plan
                </Link>{" "}
                and it lands here.
              </>
            )}
          </p>
        ) : (
          <JourneyDays entries={recent} today={today} me={me.id} members={members} startMonth={earlier.at(-1) ? dayOf(earlier.at(-1)!.r.createdAt) : undefined} />
        )}

        {/* today */}
        <div id="today" className="my-8 flex scroll-mt-6 items-center gap-3">
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand-ink">Today</span>
          <span className="whitespace-nowrap text-sm font-semibold">{dayLabel(today, today).sub}</span>
          <span className="h-0.5 flex-1 rounded-full bg-accent" />
          <span className="hidden whitespace-nowrap text-xs font-medium text-muted sm:inline">{daysLeft} days to Decision Day</span>
        </div>

        {/* ahead */}
        {overdue.length > 0 && (
          <div className="mb-8">
            <h3 className="mb-1 font-display text-xl font-bold text-due-overdue">Catch up</h3>
            <p className="mb-4 text-sm text-muted">These dates passed and they&apos;re still open. Late is still better than never for most of them.</p>
            <AheadDays marks={overdue} today={today} badges={map.badges} groupByMonth={false} />
          </div>
        )}
        <AheadDays marks={toDecisionDay} today={today} badges={map.badges} phases={map.phases.filter((p) => p.start > today && p.start <= decisionDay)} />
        {toDecisionDay.length === 0 && overdue.length === 0 && (
          <Card className="mb-6 text-sm text-muted">
            Nothing dated between now and May 1 yet. Add a school on{" "}
            <Link href="/schools" className="font-medium text-brand hover:underline">
              Schools
            </Link>{" "}
            and research puts its deadlines here, or track a scholarship.
          </Card>
        )}

        <div className="my-8 flex flex-col gap-4 rounded-2xl border border-brand/30 bg-brand-soft p-5 sm:flex-row sm:items-center">
          <LogoTile className="h-12 w-12 shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">
              {dayLabel(decisionDay, today).sub}, {short(decisionDay)} · {relativeDue(decisionDay)}
            </p>
            <p className="font-display text-2xl font-bold tracking-tight">Decision Day</p>
            <p className="text-sm text-muted">Commit to one school and send the enrollment deposit. Every gap closed, both kidneys kept.</p>
          </div>
        </div>

        {afterDecisionDay.length > 0 && (
          <div className="mb-8">
            <h3 className="mb-4 font-display text-xl font-bold">After May 1</h3>
            <AheadDays marks={afterDecisionDay} today={today} badges={map.badges} />
          </div>
        )}
        {undated.length > 0 && (
          <div>
            <h3 className="mb-1 font-display text-xl font-bold">No date yet</h3>
            <p className="mb-4 text-sm text-muted">Worth doing before May 1; nobody has set a deadline.</p>
            <ol className="ml-[0.4rem] space-y-5 border-l border-dashed border-line pb-2 sm:ml-[9.9rem]">
              {undated.map((m) => (
                <AheadItem key={m.id} m={m} badges={map.badges} />
              ))}
            </ol>
          </div>
        )}
        {map.logCapped && <p className="mt-6 text-xs text-muted">The journey shows the latest changes only.</p>}
      </section>
    </div>
  );
}

// ---------- the five stretches, with how far along each is ----------

function PhaseRail({ map }: { map: Roadmap }) {
  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="The season, in five stretches">
      {map.phases.map((p) => {
        const st = phaseState(p, map.today);
        const pr = map.progress[p.key];
        const frac = pr.total ? Math.min(1, pr.done / pr.total) : 0;
        const complete = pr.total > 0 && pr.done >= pr.total;
        const behind = st === "done" && pr.total > 0 && !complete;
        return (
          <li
            key={p.key}
            className={`flex flex-col rounded-2xl border bg-surface p-4 ${st === "now" ? "border-accent/60 ring-1 ring-accent/30" : "border-line"} ${p.key === "enroll" ? "col-span-2 sm:col-span-1" : ""}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full font-display text-xs font-bold tabular-nums ${complete ? "bg-good text-white" : st === "now" ? "bg-accent text-brand-ink" : "bg-paper text-muted"}`}
              >
                {complete ? "✓" : p.n}
              </span>
              <span className={`text-[11px] font-semibold uppercase tracking-wider ${st === "now" ? "text-accent" : "text-muted"}`}>
                {st === "now" ? "You are here" : st === "done" ? "Behind you" : relativeDue(p.start)}
              </span>
            </div>
            <p className="mt-3 font-semibold leading-tight">{p.title}</p>
            <p className="text-xs text-muted tabular-nums">
              {short(p.start)} – {short(p.end)}
            </p>
            <p className="mt-2 text-xs leading-snug text-muted">{p.blurb}</p>
            <div className="mt-auto pt-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-paper" role="img" aria-label={pr.total ? `${pr.done} of ${pr.total} done` : "Nothing to count yet"}>
                <div className={`h-full rounded-full ${complete ? "bg-good" : behind ? "bg-warn" : "bg-brand"}`} style={{ width: `${frac * 100}%` }} />
              </div>
              <p className={`mt-1.5 text-xs leading-snug ${behind ? "font-medium text-warn" : "text-muted"}`}>{pr.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- the list ----------

/** A labeled stop on the rail (Day 1). */
function Marker({ label, detail, tone }: { label: string; detail: string; tone: "muted" }) {
  return (
    <div className="mb-6 flex items-center gap-3">
      <span className={`rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold uppercase tracking-wider ${tone === "muted" ? "text-muted" : ""}`}>{label}</span>
      <span className="text-sm text-muted">{detail}</span>
    </div>
  );
}

function DayBlock({ iso, today, children, dashed }: { iso: string; today: string; children: ReactNode; dashed?: boolean }) {
  const label = dayLabel(iso, today);
  return (
    <section className="grid gap-x-6 sm:grid-cols-[9rem_1fr]">
      <div className="mb-2 self-start sm:sticky sm:top-4 sm:mb-0 sm:pt-0.5">
        <p className="font-semibold">{label.main}</p>
        <p className="text-xs text-muted">{label.sub}</p>
      </div>
      <ol className={`ml-3.5 space-y-5 border-l pb-8 ${dashed ? "border-dashed border-line" : "border-line"}`}>{children}</ol>
    </section>
  );
}

function JourneyDays({
  entries,
  today,
  me,
  members,
  startMonth,
}: {
  entries: JourneyEntry[];
  today: string;
  me: string;
  members: Roadmap["members"];
  startMonth?: string;
}) {
  const days: { iso: string; items: JourneyEntry[] }[] = [];
  for (const e of entries) {
    const iso = dayOf(e.r.createdAt);
    const last = days.at(-1);
    if (last?.iso === iso) last.items.push(e);
    else days.push({ iso, items: [e] });
  }
  const firstName = (id: string | null) => (id ? (members.find((m) => m.id === id)?.name ?? "").split(" ")[0] || null : null);
  return (
    <div>
      {days.map((d, i) => {
        const prev = i === 0 ? startMonth : days[i - 1].iso;
        const newMonth = !prev || monthOf(prev) !== monthOf(d.iso);
        return (
          <div key={d.iso}>
            {newMonth && <h3 className="mb-4 font-display text-xl font-bold tracking-tight text-muted">{monthOf(d.iso)}</h3>}
            <DayBlock iso={d.iso} today={today}>
              {d.items.map(({ r, badge, schoolName, c }) => {
                const st = KIND_STYLE[c.kind];
                const by = firstName(r.userId);
                const src = SOURCE[r.source];
                return (
                  <li key={r.id} className="relative pl-7">
                    <span aria-hidden className={`absolute -left-3.5 top-0 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ring-4 ring-paper ${st.chip}`}>
                      {st.glyph}
                    </span>
                    <p className={c.milestone ? "text-[15px] font-semibold leading-snug" : "pt-1 text-sm leading-snug text-ink/80"}>
                      <span className="sr-only">{st.label}: </span>
                      {c.title}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span className="tabular-nums">{time(r.createdAt)}</span>
                      {by && <span>· {r.userId === me ? "You" : by}</span>}
                      {schoolName && !c.title.includes(schoolName) && (
                        <span className="inline-flex items-center gap-1.5">
                          ·
                          {badge ? (
                            <Link href={`/schools/${badge.id}`} className="inline-flex items-center gap-1.5 hover:text-brand">
                              <SchoolMark id={badge.id} name={badge.name} image={badge.image} size={16} />
                              {badge.name.replace(/^The /, "")}
                            </Link>
                          ) : (
                            schoolName
                          )}
                        </span>
                      )}
                      {c.note && <span>· {c.note}</span>}
                      {src &&
                        (r.itemId ? (
                          <Link href={`/inbox#item-${r.itemId}`} className="hover:text-brand">
                            · {src} →
                          </Link>
                        ) : (
                          <span>· {src}</span>
                        ))}
                    </p>
                  </li>
                );
              })}
            </DayBlock>
          </div>
        );
      })}
    </div>
  );
}

/** What's ahead, by month and day, with the start of each stretch of the season marked on the way. */
function AheadDays({
  marks,
  today,
  badges,
  phases = [],
  groupByMonth = true,
}: {
  marks: Mark[];
  today: string;
  badges: Roadmap["badges"];
  phases?: Phase[];
  groupByMonth?: boolean;
}) {
  type Block = { type: "phase"; phase: Phase } | { type: "month"; label: string } | { type: "day"; iso: string; items: Mark[] };
  const blocks: Block[] = [];
  const queue = [...phases];
  let month = "";
  for (const m of marks) {
    while (queue.length && queue[0].start <= m.date) blocks.push({ type: "phase", phase: queue.shift()! });
    if (groupByMonth && monthOf(m.date) !== month) {
      month = monthOf(m.date);
      blocks.push({ type: "month", label: month });
    }
    const last = blocks.at(-1);
    if (last?.type === "day" && last.iso === m.date) last.items.push(m);
    else blocks.push({ type: "day", iso: m.date, items: [m] });
  }
  for (const p of queue) blocks.push({ type: "phase", phase: p });

  return (
    <div>
      {blocks.map((b) =>
        b.type === "phase" ? (
          <div key={`phase:${b.phase.key}`} className="mb-6 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
              <span className="tabular-nums">{b.phase.n}</span> · {b.phase.title} starts
            </span>
            <span className="text-xs text-muted">
              {short(b.phase.start)} – {short(b.phase.end)} · {b.phase.blurb}
            </span>
            <span className="hidden h-px flex-1 bg-line sm:block" />
          </div>
        ) : b.type === "month" ? (
          <h3 key={`month:${b.label}`} className="mb-4 font-display text-xl font-bold tracking-tight">
            {b.label}
          </h3>
        ) : (
          <DayBlock key={`day:${b.iso}`} iso={b.iso} today={today} dashed>
            {b.items.map((m) => (
              <AheadItem key={m.id} m={m} badges={badges} />
            ))}
          </DayBlock>
        ),
      )}
    </div>
  );
}

function AheadItem({ m, badges }: { m: Mark; badges: Roadmap["badges"] }) {
  const look = markLook(m);
  const badge = m.schoolId ? badges.get(m.schoolId) : undefined;
  return (
    <li className="relative pl-7">
      <span aria-hidden className={`absolute -left-3.5 top-0 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ring-4 ring-paper ${look.cls}`}>
        {look.glyph}
      </span>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug">
            <span className="sr-only">{look.label}: </span>
            {m.href ? (
              <Link href={m.href} className="hover:text-brand">
                {m.title}
              </Link>
            ) : (
              m.title
            )}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {m.date && <DueText date={m.date} className="text-xs" />}
            {badge && <SchoolMark id={badge.id} name={badge.name} image={badge.image} size={16} />}
            {m.sub && <span>{m.date ? "· " : ""}{m.sub}</span>}
          </p>
        </div>
        {m.taskId && (
          <form action={toggleTask} className="shrink-0">
            <input type="hidden" name="taskId" value={m.taskId} />
            <input type="hidden" name="done" value="true" />
            <button
              type="submit"
              aria-label={`Check off: ${m.title}`}
              title="Check off"
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-line bg-surface text-sm font-bold text-transparent transition hover:border-good hover:text-good"
            >
              ✓
            </button>
          </form>
        )}
      </div>
    </li>
  );
}
