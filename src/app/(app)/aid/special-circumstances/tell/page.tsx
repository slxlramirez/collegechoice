import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { getCase, caseProgress } from "@/lib/appeal-case";
import { caseAutoEnabled, caseReadsLeft } from "@/lib/appeal-case-ai";
import { WORK_IMPACT_LABEL } from "@/lib/appeal-schema";
import { proofDef } from "@/lib/aid-catalog";
import { Card } from "@/components/ui";
import { removeAppealFile } from "../actions";
import { BuildCaseButton, StoryForm, UploadForm } from "../forms";
import { BASE, Kicker, NextStep, fileSize, usd, when } from "../shared";

// Step 1: everything, in the family's own words, plus whatever documents they already have.
export default async function TellPage() {
  const me = await requireParent();
  const [appeal, row, progress] = await Promise.all([getAppeal(me.householdId), getCase(me.householdId), caseProgress(me.householdId)]);
  const auto = caseAutoEnabled();
  const left = auto ? await caseReadsLeft(me.householdId) : null;
  const a = appeal.answers;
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
  const years = a.incomeByYear ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card className="space-y-4">
          <div>
            <Kicker>Your story</Kicker>
            <p className="mt-1 text-sm text-muted">
              This is your first pass, not the letter. Say all of it, the way you&apos;d tell a friend, and don&apos;t polish it. We build the
              strongest case from it, then walk you through anything that needs a fact, a decision or better wording. You won&apos;t have to
              come back and rewrite this.
            </p>
          </div>
          <StoryForm initial={appeal.notes} hasCase={Boolean(row) || Boolean(appeal.caseRequestedAt)} auto={auto} />
        </Card>

        <div className="space-y-6">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <Kicker>What aid offices ask</Kicker>
              <Link href="/onboarding" className="text-sm font-semibold text-brand hover:underline">
                {story.length || years.length ? "Edit in the walkthrough →" : "Answer a few questions →"}
              </Link>
            </div>
            {story.length > 0 ? (
              <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[8.5rem_1fr]">
                {story.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted">The parent walkthrough asks who is affected, since when, what it costs, and income by year.</p>
            )}
            {years.length > 0 && (
              <table className="w-full text-sm">
                <thead className="text-left text-muted">
                  <tr>
                    <th className="py-1 font-medium">Year</th>
                    <th className="py-1 text-right font-medium">Adjusted gross income</th>
                    <th className="py-1 pl-4 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {years.map((y) => (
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

          <Card className="space-y-3">
            <div>
              <Kicker>Documents you already have</Kicker>
              <p className="mt-1 text-sm text-muted">Tax returns, an old letter, a spreadsheet of income. The Proof step lists what else is needed.</p>
            </div>
            {appeal.readable.length > 0 && (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {appeal.readable.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <a href={`${BASE}/files/${f.id}`} className="block truncate font-medium hover:text-brand" title={f.filename}>
                        {f.filename}
                      </a>
                      <span className="text-xs text-muted">{proofDef(f.docType)?.label ?? "Other"}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3 text-xs text-muted">
                      {fileSize(f.size)}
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
        </div>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 max-w-xl">
          <p className="font-semibold">{row ? "Your case" : "Build your case"}</p>
          <p className="mt-1 text-sm text-muted">
            {appeal.caseRequestedAt && !auto
              ? `Requested ${when(appeal.caseRequestedAt)}. It's written in the next review.`
              : row
                ? `Built ${when(row.createdAt)}.${progress.stale ? " You've added to your story since; build it again to take that in." : ""}`
                : "Your story, answers and documents are read into one argument, the adjustments to ask for, and the questions still open."}
            {left != null && ` ${left} read${left === 1 ? "" : "s"} left this month.`}
          </p>
        </div>
        {progress.told ? <BuildCaseButton auto={auto} label={row ? "Build it again" : "Build my case"} /> : <p className="text-sm text-muted">Save your story or add a file first.</p>}
      </Card>

      {(row || appeal.caseRequestedAt) && <NextStep href={`${BASE}/interview`}>Next: sort it out →</NextStep>}
    </div>
  );
}
