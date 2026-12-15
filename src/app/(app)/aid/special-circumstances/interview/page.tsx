import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { getCase, caseProgress } from "@/lib/appeal-case";
import { caseAutoEnabled } from "@/lib/appeal-case-ai";
import { FACT_LABEL, WORK_IMPACT_LABEL } from "@/lib/appeal-schema";
import { Badge, Card } from "@/components/ui";
import { SectionTitle } from "@/components/brand";
import { decideFact } from "../actions";
import { AnswerForm } from "../forms";
import { BASE, Kicker, NextStep, NoCaseYet, usd } from "../shared";
import { StaleBanner } from "../stale-banner";

const DECIDES = { letter: "Goes in the letter", request: "Decides a request", proof: "Decides a document" } as const;

// Step 2: what doesn't add up, what the documents say, and what's still unknown. Each answer feeds the next read.
export default async function InterviewPage() {
  const me = await requireParent();
  const [appeal, row, progress] = await Promise.all([getAppeal(me.householdId), getCase(me.householdId), caseProgress(me.householdId)]);
  if (!row) return <NoCaseYet requested={appeal.caseRequestedAt} />;
  const c = row.data;
  const auto = caseAutoEnabled();
  const answers = new Map(appeal.interview.map((x) => [x.id, x]));
  const open = c.questions.filter((q) => !answers.has(q.id));
  const proposed = appeal.proposals.filter((p) => p.status === "proposed");
  const nothing = !c.conflicts.length && !proposed.length && !open.length;

  return (
    <div className="space-y-8">
      {progress.stale && <StaleBanner builtAt={row.createdAt} requested={appeal.caseRequestedAt} auto={auto} />}

      {nothing && !appeal.interview.length && (
        <Card className="text-sm">
          <strong>Nothing open.</strong> The case found no conflicts and has no questions for you.
        </Card>
      )}

      {c.conflicts.length > 0 && (
        <section>
          <SectionTitle count={c.conflicts.length} tone="text-danger">
            Doesn&apos;t add up
          </SectionTitle>
          <p className="mb-3 max-w-2xl text-sm text-muted">One wrong date gives an aid officer a reason to doubt the rest. Settle each of these in your story or an answer below.</p>
          <div className="grid gap-4 md:grid-cols-2">
            {c.conflicts.map((x, i) => (
              <Card key={i} className="space-y-2 !p-5">
                <p className="font-semibold">{x.what}</p>
                <p className="text-sm text-muted">{x.sources}</p>
                <p className="rounded-xl bg-paper p-3 text-sm">
                  <span className="font-medium">Fix: </span>
                  {x.fix}
                </p>
              </Card>
            ))}
          </div>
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

      {open.length > 0 && (
        <section>
          <SectionTitle count={open.length}>Still to answer</SectionTitle>
          <div className="space-y-4">
            {open.map((q) => (
              <Card key={q.id} className="space-y-3 !p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="max-w-2xl font-semibold">{q.question}</p>
                  <Badge tone="accent">{DECIDES[q.decides]}</Badge>
                </div>
                <p className="text-sm text-muted">{q.why}</p>
                <AnswerForm id={q.id} question={q.question} why={q.why} initial="" />
              </Card>
            ))}
          </div>
        </section>
      )}

      {appeal.interview.length > 0 && (
        <section>
          <SectionTitle count={appeal.interview.length} tone="text-muted">
            Answered
          </SectionTitle>
          <div className="space-y-4">
            {appeal.interview.map((x) => (
              <Card key={x.id} className="space-y-3 !p-5">
                <Kicker>{x.question}</Kicker>
                <AnswerForm id={x.id} question={x.question} why={x.why} initial={x.answer} />
              </Card>
            ))}
          </div>
        </section>
      )}

      <NextStep href={`${BASE}/case`}>Next: the case →</NextStep>
    </div>
  );
}
