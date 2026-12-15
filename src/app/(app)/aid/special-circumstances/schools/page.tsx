import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { appealAutoEnabled } from "@/lib/appeal-ai";
import { getCase, schoolFits, type SchoolFit } from "@/lib/appeal-case";
import type { FormFit } from "@/lib/aid-catalog";
import type { Likelihood } from "@/lib/appeal-schema";
import { loadSchoolBadges } from "@/lib/school-data";
import { Button, Card, Input } from "@/components/ui";
import { SectionTitle } from "@/components/brand";
import { SchoolMark } from "../../../schools/tabs";
import { saveSchoolAid } from "../actions";
import { RequestButton } from "../forms";
import { Dots, Kicker, NoCaseYet, when } from "../shared";

const STAGE: Record<SchoolFit["stage"], { label: string; note: string; cls: string }> = {
  forms: { label: "Forms first", note: "The aid forms aren't in yet. A school can't reconsider a need calculation it hasn't made.", cls: "bg-danger-soft text-danger" },
  offer: { label: "Waiting on the offer", note: "Forms are in. Ask the office whether it reviews special circumstances before the first offer.", cls: "bg-accent-soft text-accent" },
  ready: { label: "Ready to send", note: "The school has calculated need. Send once the proof is settled, and before any deposit.", cls: "bg-good-soft text-good" },
  sent: { label: "Sent", note: "Follow up 10 business days after sending.", cls: "bg-brand-soft text-ink" },
  decided: { label: "Decided", note: "Record the new aid on the school's page. Ask again next year: adjustments rarely carry over.", cls: "bg-paper text-muted border border-line" },
};
const FIT: Record<FormFit, { label: string; cls: string }> = {
  yes: { label: "Ask", cls: "bg-good-soft text-good" },
  rarely: { label: "Rarely granted", cls: "bg-accent-soft text-accent" },
  no: { label: "Leave out here", cls: "bg-paper text-muted border border-line" },
};
const LIKELY: Record<Likelihood, string> = { strong: "Most likely to help", possible: "Worth asking", unlikely: "Less likely" };

// Step 5: how the case lands at each school, what to ask its aid office first, and where it stands.
export default async function SchoolsStepPage() {
  const me = await requireParent();
  const [appeal, row, badges] = await Promise.all([getAppeal(me.householdId), getCase(me.householdId), loadSchoolBadges(me.householdId)]);
  if (!row) return <NoCaseYet requested={appeal.caseRequestedAt} />;
  const fits = await schoolFits(me.householdId, row.data);
  const plan = appeal.plan?.data;
  const planFor = (name: string) => plan?.schools.find((s) => s.school.toLowerCase() === name.toLowerCase());
  const auto = appealAutoEnabled();

  return (
    <div className="space-y-8">
      <p className="max-w-2xl text-sm text-muted">
        The same story goes to every school. The requests differ: schools that use the CSS Profile count your home and savings, so only they
        can act on those. Ask each office its questions before you send, and write down what it says.
      </p>

      {fits.length === 0 && (
        <Card className="text-sm">
          No schools on your list yet. <Link href="/schools" className="font-semibold text-brand hover:underline">Add one →</Link>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {fits.map((s) => {
          const badge = badges.get(s.id);
          const st = STAGE[s.stage];
          const p = planFor(s.name);
          return (
            <Card key={s.id} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {badge && <SchoolMark id={badge.id} name={badge.name} image={badge.image} size={32} />}
                  <div className="min-w-0">
                    <Link href={`/schools/${s.id}`} className="font-semibold hover:text-brand">
                      {s.name}
                    </Link>
                    <p className="text-xs text-muted">{s.forms.length ? s.forms.join(" + ") : "Aid forms not researched yet"}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
              </div>
              <p className="text-sm text-muted">
                {st.note}{" "}
                {(s.stage === "forms" || s.stage === "offer") && (
                  <Link href="/aid" className="font-medium text-brand hover:underline">
                    Update on Financial aid →
                  </Link>
                )}
              </p>

              <div>
                <Kicker>Requests here</Kicker>
                <ul className="mt-2 space-y-2 text-sm">
                  {s.requests.map((r) => (
                    <li key={r.key} className="flex items-start justify-between gap-3">
                      <span className={r.fit === "no" ? "text-muted" : ""}>
                        {r.label}
                        {r.fit !== "no" && <span className="block text-xs text-muted">{r.figure}</span>}
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${FIT[r.fit].cls}`}>{FIT[r.fit].label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {p && (
                <div className="rounded-xl bg-paper p-3 text-sm">
                  <Kicker>{LIKELY[p.likelihood]}</Kicker>
                  <p className="mt-1 text-muted">{p.why}</p>
                  <p className="mt-2">
                    <span className="font-medium">How: </span>
                    {p.howToAsk}
                  </p>
                </div>
              )}

              <form action={saveSchoolAid} className="space-y-3 border-t border-line pt-3">
                <input type="hidden" name="schoolId" value={s.id} />
                <Kicker>Ask the aid office first</Kicker>
                {s.questions.map((q) => (
                  <label key={q.key} className="block text-sm">
                    <span className="mb-1 block">{q.question}</span>
                    <Input name={`office:${q.key}`} defaultValue={q.answer} maxLength={1000} placeholder="What they said" className="!py-2 text-sm" />
                  </label>
                ))}
                <div className="flex items-center justify-between gap-3">
                  <Button type="submit" variant="secondary">
                    Save what they said
                  </Button>
                  {s.aidUrl && (
                    <a href={s.aidUrl} target="_blank" rel="noreferrer" className="text-sm font-medium text-brand hover:underline">
                      Aid office page ↗
                    </a>
                  )}
                </div>
              </form>
            </Card>
          );
        })}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <p className="font-semibold">How likely each school is to help</p>
          <p className="mt-1 text-sm text-muted">
            {appeal.requestedAt && !auto
              ? `Requested ${when(appeal.requestedAt)}. It's read in the next review.`
              : appeal.plan
                ? `Read against your schools and need-based scholarships on ${when(appeal.plan.createdAt)}.`
                : "A second read weighs your packet against each school's aid policy and your need-based scholarships."}
          </p>
        </div>
        <RequestButton auto={auto} label={appeal.plan ? "Read it again" : "Read against my schools"} />
      </Card>

      {plan && plan.scholarships.length > 0 && (
        <section>
          <SectionTitle count={plan.scholarships.length}>Need-based scholarships to try</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {plan.scholarships.map((x) => (
              <Card key={x.name} className="space-y-2 !p-5">
                <p className="font-semibold">{x.name}</p>
                <p className="text-sm text-muted">{x.why}</p>
                <p className="text-sm">
                  <span className="font-medium">How: </span>
                  {x.approach}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {plan && plan.timing.length > 0 && (
        <Card className="space-y-3">
          <Kicker>When</Kicker>
          <Dots items={plan.timing} />
        </Card>
      )}

      <Card className="border-brand/30 bg-brand-soft/40 text-sm">
        <strong>Coming next:</strong> the letter, a one-page financial snapshot and a packet per school, built from this case.
      </Card>
    </div>
  );
}
