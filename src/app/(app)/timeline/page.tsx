import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { loadSchoolBadges } from "@/lib/school-data";
import { KIND_STYLE, classify, type Classified } from "@/lib/timeline";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/brand";
import { SchoolMark } from "../schools/tabs";

export const metadata = { title: "Timeline · Keep Your Kidneys" };

const TZ = "America/Chicago";
const LIMIT = 600;

const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const monthKey = (d: Date) => d.toLocaleDateString("en-US", { timeZone: TZ, month: "long", year: "numeric" });
/** The instant n days ago. */
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const time = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

function dayLabel(d: Date): { main: string; sub: string } {
  const key = dayKey(d);
  const now = new Date();
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000));
  const weekday = d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "long" });
  const date = d.toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });
  if (key === today) return { main: "Today", sub: `${weekday}, ${date}` };
  if (key === yesterday) return { main: "Yesterday", sub: `${weekday}, ${date}` };
  return { main: weekday, sub: date };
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
  const db = await getDb();

  const [members, badges] = await Promise.all([
    db.query.users.findMany({ where: eq(schema.users.householdId, me.householdId), columns: { id: true, name: true, role: true } }),
    loadSchoolBadges(me.householdId),
  ]);
  const who = typeof sp.who === "string" && members.some((m) => m.id === sp.who) ? sp.who : null;

  const rows = await db.query.changeLog.findMany({
    where: and(eq(schema.changeLog.householdId, me.householdId), who ? eq(schema.changeLog.userId, who) : undefined),
    orderBy: [desc(schema.changeLog.createdAt)],
    limit: LIMIT,
  });

  const people = new Map(members.map((m) => [m.id, m]));
  const firstName = (id: string | null) => (id ? (people.get(id)?.name ?? "").split(" ")[0] || null : null);

  const entries = rows
    // the family profile (income, budget) is for parents only
    .filter((r) => me.role === "parent" || r.entity !== "profile")
    .map((r) => {
      const badge = r.schoolId ? badges.get(r.schoolId) : undefined;
      const schoolName = badge?.name ?? r.schoolName;
      return { r, badge, schoolName, c: classify(r, schoolName) };
    });
  const shown = showAll ? entries : entries.filter((e) => e.c.milestone);

  // the last 30 days, whatever the filter
  const since = daysAgo(30);
  const recent = entries.filter((e) => e.r.createdAt >= since).map((e) => e.c);
  const n = (f: (c: Classified) => boolean) => recent.filter(f).length;
  const aidAdded = recent.reduce((sum, c) => sum + ((c.kind === "aid" || c.kind === "scholarship_won") && c.amount ? c.amount : 0), 0);
  const stats = [
    { label: "Checked off", value: String(n((c) => c.kind === "done")), tone: "text-good" },
    { label: "Applications sent", value: String(n((c) => c.kind === "applied")), tone: "" },
    { label: "Aid added", value: aidAdded ? `$${aidAdded.toLocaleString("en-US")}/yr` : "$0", tone: aidAdded ? "text-good" : "" },
    { label: "Scholarships in", value: String(n((c) => c.kind === "scholarship_submitted" || c.kind === "scholarship_won")), tone: "" },
  ];

  // group: month → day → entries
  type Entry = (typeof shown)[number];
  const days: { key: string; month: string; date: Date; items: Entry[] }[] = [];
  for (const e of shown) {
    const key = dayKey(e.r.createdAt);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(e);
    else days.push({ key, month: monthKey(e.r.createdAt), date: e.r.createdAt, items: [e] });
  }

  const href = (p: { show?: string | null; who?: string | null }) => {
    const q = new URLSearchParams();
    const s = p.show === undefined ? (showAll ? "all" : null) : p.show;
    const w = p.who === undefined ? who : p.who;
    if (s) q.set("show", s);
    if (w) q.set("who", w);
    const qs = q.toString();
    return qs ? `/timeline?${qs}` : "/timeline";
  };
  const pill = (on: boolean) => `rounded-lg px-3 py-1.5 font-semibold ${on ? "bg-brand text-brand-ink" : "text-muted hover:text-ink"}`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Look how far you've come"
        title="Timeline"
        lede="Everything the family has done, newest first: to-dos checked off, applications, decisions, aid and scholarships. Updates read from emails show up here too."
        aside={
          <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1 text-sm">
            <Link href={href({ show: null })} className={pill(!showAll)}>
              Milestones
            </Link>
            <Link href={href({ show: "all" })} className={pill(showAll)}>
              Everything
            </Link>
          </div>
        }
      />

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Last 30 days</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <Card key={s.label} className="!p-4">
              <p className="text-xs font-medium text-muted">{s.label}</p>
              <p className={`mt-1 font-display text-3xl font-bold tabular-nums ${s.tone}`}>{s.value}</p>
            </Card>
          ))}
        </div>
      </div>

      {members.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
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

      {days.length === 0 ? (
        <Card className="text-muted">
          {entries.length === 0 ? (
            <>
              Nothing here yet. Check off something on the{" "}
              <Link href="/plan" className="font-medium text-brand hover:underline">
                Game plan
              </Link>{" "}
              and it shows up here.
            </>
          ) : (
            <>
              No milestones yet{who ? " for this person" : ""}.{" "}
              <Link href={href({ show: "all" })} className="font-medium text-brand hover:underline">
                See everything
              </Link>
            </>
          )}
        </Card>
      ) : (
        <div>
          {days.map((d, i) => {
            const label = dayLabel(d.date);
            const newMonth = i === 0 || days[i - 1].month !== d.month;
            return (
              <div key={d.key}>
                {newMonth && <h2 className={`mb-4 font-display text-2xl font-bold tracking-tight ${i === 0 ? "" : "mt-6"}`}>{d.month}</h2>}
                <section className="grid gap-x-6 sm:grid-cols-[9rem_1fr]">
                  <div className="mb-2 self-start sm:sticky sm:top-4 sm:mb-0 sm:pt-0.5">
                    <p className="font-semibold">{label.main}</p>
                    <p className="text-xs text-muted">{label.sub}</p>
                  </div>
                  <ol className="ml-3.5 space-y-5 border-l border-line pb-8">
                    {d.items.map(({ r, badge, schoolName, c }) => {
                      const st = KIND_STYLE[c.kind];
                      const by = firstName(r.userId);
                      const src = SOURCE[r.source];
                      return (
                        <li key={r.id} className="relative pl-7">
                          <span
                            aria-hidden
                            className={`absolute -left-3.5 top-0 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ring-4 ring-paper ${st.chip}`}
                          >
                            {st.glyph}
                          </span>
                          <p className={c.milestone ? "text-[15px] font-semibold leading-snug" : "pt-1 text-sm leading-snug text-ink/80"}>
                            <span className="sr-only">{st.label}: </span>
                            {c.title}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                            <span className="tabular-nums">{time(r.createdAt)}</span>
                            {by && <span>· {r.userId === me.id ? "You" : by}</span>}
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
                  </ol>
                </section>
              </div>
            );
          })}
          {rows.length === LIMIT && <p className="text-xs text-muted">Showing the latest {LIMIT} changes.</p>}
        </div>
      )}
    </div>
  );
}
