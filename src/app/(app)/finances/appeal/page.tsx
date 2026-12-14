import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { appealAutoEnabled } from "@/lib/appeal-ai";
import { DOC_TYPES, FACT_LABEL, WORK_IMPACT_LABEL, type Likelihood } from "@/lib/appeal-schema";
import { loadSchoolBadges } from "@/lib/school-data";
import { Card } from "@/components/ui";
import { SchoolMark } from "../../schools/tabs";
import { decideFact, removeAppealFile } from "./actions";
import { NotesForm, RequestButton, UploadForm } from "./forms";

export const metadata = { title: "Special circumstances · College Choice" };

const TZ = "America/Chicago";
const when = (d: Date) => d.toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

const LIKELY: Record<Likelihood, { label: string; cls: string }> = {
  strong: { label: "Most likely to help", cls: "bg-good-soft text-good" },
  possible: { label: "Worth asking", cls: "bg-accent-soft text-accent" },
  unlikely: { label: "Less likely", cls: "bg-paper text-muted border border-line" },
};
const ORDER: Likelihood[] = ["strong", "possible", "unlikely"];

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2.5">
          <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-muted" />
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

// Parents only: the packet is about the family's health and income.
export default async function AppealPage() {
  const me = await requireParent();
  const [appeal, badges] = await Promise.all([getAppeal(me.householdId), loadSchoolBadges(me.householdId)]);
  const auto = appealAutoEnabled();
  const plan = appeal.plan?.data;
  const byName = new Map([...badges.values()].map((b) => [b.name.toLowerCase(), b]));
  const a = appeal.answers;
  const hasStory = Object.keys(a).length > 0;
  const hasPacket = appeal.files.length > 0 || appeal.notes.trim() !== "" || hasStory;
  const proposed = appeal.proposals.filter((p) => p.status === "proposed");
  const docLabel = (k: string) => DOC_TYPES.find((d) => d.key === k)?.label ?? "Other";
  const usd = (n: number | undefined) => (n == null ? "" : `$${Math.round(n).toLocaleString("en-US")}`);
  const story: [string, string][] = (
    [
      ["Health limits work", a.healthLimitsWork === "yes" ? [a.whoAffected, a.condition, a.since && `since ${a.since}`].filter(Boolean).join(" · ") || "Yes" : a.healthLimitsWork === "no" ? "No" : ""],
      ["Effect on work", a.workImpact ? WORK_IMPACT_LABEL[a.workImpact] : ""],
      ["Medical costs", a.medicalCostsPerYear != null ? `${usd(a.medicalCostsPerYear)}/yr` : ""],
      ["Caregiving", a.caregiving === "yes" ? a.caregivingDetail || "Yes" : ""],
      ["Income change", a.incomeDrop === "yes" ? a.incomeDropDetail || "Yes" : ""],
      ["Also", a.otherCircumstances ?? ""],
    ] as [string, string][]
  ).filter(([, v]) => v);
  const stale = appeal.plan && appeal.files.some((f) => f.createdAt > appeal.plan!.createdAt);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-accent">Parents only</p>
          <h1 className="mt-1 font-display text-3xl">Special circumstances</h1>
          <p className="mt-1 max-w-2xl text-muted">
            When an illness, disability, caregiving or a job change has limited what your family earns, a college&apos;s financial aid
            office can use <em>professional judgment</em> to reconsider your aid, and some need-based scholarships weigh the same story.
            Drop off your packet here; it&apos;s read against every school and scholarship on your list.
          </p>
        </div>
        <Link href="/finances" className="text-sm font-medium text-muted hover:text-ink">
          ← Finances
        </Link>
      </div>

      <Card className="border-brand/30 bg-brand-soft/40 text-sm">
        <strong>Private.</strong> Only parents can open this page. Students never see the packet or the plan, and it isn&apos;t in the
        shared timeline. Files are read only to write your plan{auto ? " (through Claude, Anthropic's AI)" : " (in a review session)"}.
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Your story</p>
          <Link href="/onboarding" className="text-sm font-semibold text-brand hover:underline">
            {hasStory ? "Edit in the walkthrough →" : "Answer a few questions →"}
          </Link>
        </div>
        {story.length > 0 ? (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
            {story.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted">
            The parent walkthrough asks the questions aid offices ask: what limits work and since when, costs, caregiving, and income by year.
          </p>
        )}
        {(a.incomeByYear ?? []).length > 0 && (
          <table className="w-full max-w-md text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 font-medium">Year</th>
                <th className="py-1 text-right font-medium">Adjusted gross income</th>
                <th className="py-1 pl-4 font-medium">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(a.incomeByYear ?? []).map((y) => (
                <tr key={y.year}>
                  <td className="py-1 tabular-nums">{y.year}</td>
                  <td className="py-1 text-right tabular-nums">{usd(y.agi)}</td>
                  <td className="py-1 pl-4 text-muted">{y.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {proposed.length > 0 && (
        <Card className="space-y-3 border-accent/40">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Found in your documents</p>
            <p className="mt-1 text-sm text-muted">Check each one against its source. Accepted facts go into your answers and the next plan.</p>
          </div>
          <ul className="divide-y divide-line">
            {proposed.map((f) => (
              <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p>
                    <span className="font-medium">
                      {FACT_LABEL[f.field]}
                      {f.year ? ` (${f.year})` : ""}:
                    </span>{" "}
                    {f.field === "agi" || f.field === "medical_costs" ? usd(Number(f.value.replace(/[$,\s]/g, ""))) : f.field === "work_impact" ? (WORK_IMPACT_LABEL[f.value as keyof typeof WORK_IMPACT_LABEL] ?? f.value) : f.value}
                  </p>
                  <p className="text-xs text-muted">
                    {f.source}
                    {f.quote && <> · &ldquo;{f.quote}&rdquo;</>}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <form action={decideFact}>
                    <input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="decision" value="accept" />
                    <button type="submit" className="rounded-lg bg-good px-3 py-1.5 text-xs font-semibold text-white">
                      Accept
                    </button>
                  </form>
                  <form action={decideFact}>
                    <input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="decision" value="dismiss" />
                    <button type="submit" className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink">
                      Dismiss
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">1 · The packet</p>
            <p className="mt-1 text-sm text-muted">Your letter, a physician&apos;s letter, income history (tax years before and after), anything that shows the effect.</p>
          </div>
          {appeal.files.length > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {appeal.files.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <a href={`/finances/appeal/files/${f.id}`} className="block truncate font-medium hover:text-brand" title={f.filename}>
                      {f.filename}
                    </a>
                    <span className="text-xs text-muted">{docLabel(f.docType)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-xs text-muted">
                    {size(f.size)}
                    <form action={removeAppealFile}>
                      <input type="hidden" name="id" value={f.id} />
                      <button type="submit" className="hover:text-danger">
                        Remove
                      </button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <UploadForm />
        </Card>

        <Card className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">2 · Notes</p>
            <p className="mt-1 text-sm text-muted">Optional. Context in your own words.</p>
          </div>
          <NotesForm initial={appeal.notes} />
        </Card>

        <Card className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">3 · The plan</p>
            <p className="mt-1 text-sm text-muted">
              Which schools are most likely to help, what to ask each one, and which need-based scholarships to try with your story.
            </p>
          </div>
          {appeal.requestedAt && !auto ? (
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent">Requested {when(appeal.requestedAt)}. It&apos;s read in the next review.</p>
          ) : appeal.plan ? (
            <p className="text-sm text-muted">
              Plan written {when(appeal.plan.createdAt)}.{stale ? " Files were added since; ask for a new read." : ""}
            </p>
          ) : null}
          {hasPacket && <RequestButton auto={auto} label={appeal.plan ? "Read it again" : "Read my packet"} />}
          {!hasPacket && <p className="text-sm text-muted">Add a file, your story or notes first.</p>}
        </Card>
      </div>

      {plan && (
        <div className="space-y-8">
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold tracking-tight">Your case</h2>
            <Card>
              <p className="leading-relaxed">{plan.summary}</p>
            </Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-good">What makes it strong</p>
                <List items={plan.strengths} />
              </Card>
              <Card className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Add before you send</p>
                {plan.gaps.length ? <List items={plan.gaps} /> : <p className="text-sm text-muted">Nothing missing. 🎉</p>}
              </Card>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold tracking-tight">School by school</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {[...plan.schools]
                .sort((a, b) => ORDER.indexOf(a.likelihood) - ORDER.indexOf(b.likelihood))
                .map((s) => {
                  const badge = byName.get(s.school.toLowerCase());
                  const l = LIKELY[s.likelihood];
                  return (
                    <Card key={s.school} className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {badge && <SchoolMark id={badge.id} name={badge.name} image={badge.image} size={32} />}
                          {badge ? (
                            <Link href={`/schools/${badge.id}`} className="font-semibold hover:text-brand">
                              {s.school}
                            </Link>
                          ) : (
                            <span className="font-semibold">{s.school}</span>
                          )}
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${l.cls}`}>{l.label}</span>
                      </div>
                      <p className="text-sm text-muted">{s.why}</p>
                      <div className="rounded-xl bg-paper p-3 text-sm">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Ask for</p>
                        <p className="mt-1">{s.ask}</p>
                      </div>
                      <div className="text-sm">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted">How</p>
                        <p className="mt-1">{s.howToAsk}</p>
                      </div>
                    </Card>
                  );
                })}
            </div>
          </section>

          {plan.scholarships.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-2xl font-bold tracking-tight">Need-based scholarships to try</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {plan.scholarships.map((s) => (
                  <Card key={s.name} className="space-y-2 !p-5">
                    <p className="font-semibold">{s.name}</p>
                    <p className="text-sm text-muted">{s.why}</p>
                    <p className="text-sm">
                      <span className="font-medium">How: </span>
                      {s.approach}
                    </p>
                  </Card>
                ))}
              </div>
              <Link href="/scholarships" className="inline-block text-sm font-medium text-brand hover:underline">
                All scholarships →
              </Link>
            </section>
          )}

          <section className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Writing the letter</p>
              <List items={plan.letterTips} />
            </Card>
            <Card className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">When</p>
              <ol className="space-y-2 text-sm">
                {plan.timing.map((t, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-brand-ink">{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </section>
          <p className="text-xs text-muted">This is guidance, not a promise: each school decides. Keep copies of everything you send.</p>
        </div>
      )}
    </div>
  );
}
