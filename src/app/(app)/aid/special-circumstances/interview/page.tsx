import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { getCase, caseProgress } from "@/lib/appeal-case";
import { caseAutoEnabled } from "@/lib/appeal-case-ai";
import { FACT_LABEL, WORK_IMPACT_LABEL } from "@/lib/appeal-schema";
import { sortProgress, type SortItem } from "@/lib/appeal-sort";
import { Badge, Button, Card, Input } from "@/components/ui";
import { SectionTitle } from "@/components/brand";
import { decideFact, reopenItem, settleItem } from "../actions";
import { BASE, Kicker, NextStep, NoCaseYet, usd } from "../shared";
import { StaleBanner } from "../stale-banner";

const HERE = `${BASE}/interview`;
const KIND = { wording: "Wording", fact: "A fact we need", choice: "Your call" } as const;
const DECIDES = { letter: "Goes in the letter", request: "Decides a request", proof: "Decides a document" } as const;
const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const fold = "cursor-pointer text-sm font-semibold text-muted hover:text-ink";

/** "That isn't right": their correction, kept for the next read of the case. */
function NotRight({ label = "That isn't right" }: { label?: string }) {
  return (
    <details>
      <summary className={fold}>{label}</summary>
      <div className="mt-3 space-y-2">
        <textarea name="text-wrong" rows={2} maxLength={1500} className={area} placeholder="Tell us what's true instead. A sentence is enough." />
        <Button type="submit" variant="secondary" name="mode" value="wrong">
          Save my correction
        </Button>
      </div>
    </details>
  );
}

/** The item being settled, with the one or two things to do about it. */
function Current({ item, n, total, skipTo }: { item: SortItem; n: number; total: number; skipTo: string | null }) {
  return (
    <Card className="space-y-5 border-brand/40 !p-6 sm:!p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Kicker>
          {n} of {total}
        </Kicker>
        <div className="flex gap-2">
          <Badge tone="accent">{KIND[item.kind]}</Badge>
          {item.decides && <Badge>{DECIDES[item.decides]}</Badge>}
        </div>
      </div>
      <div>
        <h2 className="max-w-2xl font-display text-2xl font-bold tracking-tight">{item.title}</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">{item.detail}</p>
      </div>

      <form action={settleItem} className="space-y-5">
        <input type="hidden" name="id" value={item.id} />

        {item.kind === "wording" && (
          <>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-line bg-paper p-4">
                <Kicker>You said</Kicker>
                <p className="mt-2 text-muted line-through decoration-danger/50">{item.said}</p>
              </div>
              <div className="rounded-xl border border-good/40 bg-good-soft/40 p-4">
                <Kicker className="text-good">The letter will say</Kicker>
                <p className="mt-2 font-medium">{item.suggest}</p>
              </div>
            </div>
            {item.fix && <p className="max-w-2xl text-sm text-muted">{item.fix}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" name="mode" value="use">
                Use this wording
              </Button>
              <span className="text-xs text-muted">Nothing to retype. Your story stays as you wrote it.</span>
            </div>
            <details>
              <summary className={fold}>Write my own</summary>
              <div className="mt-3 space-y-2">
                <textarea name="text-own" rows={2} maxLength={1500} defaultValue={item.suggest} className={area} />
                <Button type="submit" variant="secondary" name="mode" value="own">
                  Use my wording
                </Button>
              </div>
            </details>
            <NotRight />
          </>
        )}

        {item.kind === "fact" && (
          <>
            {item.ask && <p className="max-w-2xl font-medium">{item.ask}</p>}
            {item.fix && <p className="max-w-2xl text-sm text-muted">{item.fix}</p>}
            <div className="flex max-w-2xl flex-wrap gap-3">
              <Input name="text-answer" maxLength={1500} placeholder="A number, a date or a sentence" className="min-w-0 flex-1" autoFocus />
              <Button type="submit" name="mode" value="answer">
                Save
              </Button>
            </div>
            {!item.decides && <NotRight label="The question is off" />}
          </>
        )}

        {item.kind === "choice" && (
          <>
            {item.fix && <p className="max-w-2xl text-sm text-muted">{item.fix}</p>}
            <div className="flex flex-col items-start gap-2">
              {item.options.map((o, i) => (
                <Button key={i} type="submit" variant={i === 0 && item.options.length === 1 ? "primary" : "secondary"} name="mode" value={`pick:${i}`} className="text-left">
                  {o}
                </Button>
              ))}
            </div>
            <details>
              <summary className={fold}>Something else</summary>
              <div className="mt-3 space-y-2">
                <textarea name="text-answer" rows={2} maxLength={1500} className={area} placeholder="Say what's true. A sentence is enough." />
                <Button type="submit" variant="secondary" name="mode" value="answer">
                  Save my answer
                </Button>
              </div>
            </details>
          </>
        )}
      </form>

      {skipTo && (
        <p className="border-t border-line pt-4 text-sm">
          <Link href={`${HERE}?at=${encodeURIComponent(skipTo)}`} className="font-semibold text-muted hover:text-ink">
            Skip for now →
          </Link>
        </p>
      )}
    </Card>
  );
}

// Step 2, Sort it out: everything the case needs from the family, one at a time. What doesn't add
// up comes with its way out (agree to a wording, give a fact, pick an answer), then the open
// questions, then what the documents say. Each one settled feeds the next read and the letter.
export default async function SortItOutPage({ searchParams }: { searchParams: Promise<{ at?: string }> }) {
  const me = await requireParent();
  const [{ at }, appeal, row, progress] = await Promise.all([searchParams, getAppeal(me.householdId), getCase(me.householdId), caseProgress(me.householdId)]);
  if (!row) return <NoCaseYet requested={appeal.caseRequestedAt} />;
  const auto = caseAutoEnabled();
  const { open, settled, earlier, total } = sortProgress(row.data, appeal.interview);
  const proposed = appeal.proposals.filter((p) => p.status === "proposed");
  const current = open.find((i) => i.id === at) ?? open[0];
  const rest = open.filter((i) => i !== current);
  const after = current ? (open[open.indexOf(current) + 1] ?? (open[0] !== current ? open[0] : null)) : null;
  const done = total - open.length;

  return (
    <div className="space-y-8">
      {progress.stale && open.length === 0 && <StaleBanner changes={progress.changes} builtAt={row.createdAt} requested={appeal.caseRequestedAt} auto={auto} sorted />}

      {total > 0 && (
        <div>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <p className="font-semibold">{open.length ? `${open.length} to sort out` : "Everything is sorted out"}</p>
            <p className="text-muted tabular-nums">
              {done} of {total} settled
            </p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <div className="h-full rounded-full bg-good transition-all" style={{ width: `${(done / total) * 100}%` }} />
          </div>
          {open.length > 0 && (
            <p className="mt-2 max-w-2xl text-sm text-muted">
              One at a time. Most take a click or a single number, and you never have to go back and rewrite your story: the letter is written
              from what you settle here.
            </p>
          )}
        </div>
      )}

      {total === 0 && !proposed.length && !earlier.length && (
        <Card className="text-sm">
          <strong>Nothing to sort out.</strong> The case found nothing that doesn&apos;t add up and has no questions for you.
        </Card>
      )}

      {current && <Current key={current.id} item={current} n={total - open.length + 1} total={total} skipTo={after?.id ?? null} />}

      {rest.length > 0 && (
        <section>
          <SectionTitle count={rest.length}>Up next</SectionTitle>
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {rest.map((i) => (
                <li key={i.id}>
                  <Link href={`${HERE}?at=${encodeURIComponent(i.id)}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-paper">
                    <span className="min-w-0 truncate">{i.title}</span>
                    <span className="shrink-0 text-xs text-muted">{KIND[i.kind]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {proposed.length > 0 && (
        <section>
          <SectionTitle count={proposed.length}>Found in your documents</SectionTitle>
          <p className="mb-3 max-w-2xl text-sm text-muted">Check each one against its source. Accepted facts go into your answers and the next read.</p>
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {proposed.map((f) => (
                <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p>
                      <span className="font-medium">
                        {FACT_LABEL[f.field]}
                        {f.year ? ` (${f.year})` : ""}:
                      </span>{" "}
                      {f.field === "agi" || f.field === "medical_costs"
                        ? usd(Number(f.value.replace(/[$,\s]/g, "")))
                        : f.field === "work_impact"
                          ? (WORK_IMPACT_LABEL[f.value as keyof typeof WORK_IMPACT_LABEL] ?? f.value)
                          : f.value}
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
        </section>
      )}

      {progress.stale && open.length > 0 && (
        <p className="text-sm text-muted">
          What you settle is saved as you go. When you&apos;re through, you&apos;ll rebuild the case here so the letter uses all of it.
        </p>
      )}

      {(settled.length > 0 || earlier.length > 0) && (
        <section>
          <SectionTitle count={settled.length + earlier.length} tone="text-muted">
            Settled
          </SectionTitle>
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {[...settled.map((s) => ({ id: s.item.id, title: s.item.title, answer: s.answer.answer, live: true })), ...earlier.map((a) => ({ id: a.id, title: a.question, answer: a.answer, live: false }))].map((s) => (
                <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0 max-w-2xl">
                    <p className="text-muted">{s.title}</p>
                    <p className="mt-0.5 font-medium">{s.answer}</p>
                  </div>
                  <form action={reopenItem}>
                    <input type="hidden" name="id" value={s.id} />
                    <button type="submit" className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink">
                      {s.live ? "Change" : "Remove"}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <NextStep href={`${BASE}/case`}>Next: the case →</NextStep>
    </div>
  );
}
