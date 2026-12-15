import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { caseProgress, schoolFits } from "@/lib/appeal-case";
import { caseAutoEnabled } from "@/lib/appeal-case-ai";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/brand";
import { StepNav, type Step } from "./step-nav";

export const metadata = { title: "Special circumstances · Keep Your Kidneys" };

const BASE = "/aid/special-circumstances";

// Parents only: the packet is about the family's health and income. Every step shares this frame.
export default async function SpecialCircumstancesLayout({ children }: LayoutProps<"/aid/special-circumstances">) {
  const me = await requireParent();
  const [p, schools] = await Promise.all([caseProgress(me.householdId), schoolFits(me.householdId, null)]);
  const ready = schools.filter((s) => s.stage === "ready" || s.stage === "sent" || s.stage === "decided").length;
  const steps: Step[] = [
    { href: `${BASE}/tell`, label: "Tell it", note: p.told ? "Saved" : "Start here", done: p.told },
    {
      href: `${BASE}/interview`,
      label: "Interview",
      note: !p.hasCase ? "After your story" : p.openQuestions ? `${p.openQuestions} open` : "Nothing open",
      done: p.hasCase && p.openQuestions === 0,
    },
    { href: `${BASE}/case`, label: "The case", note: !p.hasCase ? (p.requested ? "Requested" : "Not built yet") : p.stale ? "Out of date" : "Ready", done: p.hasCase && !p.stale },
    { href: `${BASE}/proof`, label: "Proof", note: p.proofsTotal ? `${p.proofsDone} of ${p.proofsTotal}` : "After your case", done: p.proofsTotal > 0 && p.proofsDone === p.proofsTotal },
    { href: `${BASE}/schools`, label: "Schools", note: schools.length ? `${ready} of ${schools.length} ready` : "No schools yet", done: schools.length > 0 && ready === schools.length },
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Financial aid · Parents only"
        title="Special circumstances"
        lede={
          <>
            When an illness, a job change or caregiving limits what your family earns, a college&apos;s aid office can use{" "}
            <em>professional judgment</em> to reconsider. Tell the whole story here. The steps turn it into claims, the adjustments to ask
            for, and the documents that prove each one.
          </>
        }
        aside={
          <Link href="/aid" className="text-sm font-medium text-muted hover:text-ink">
            ← Financial aid
          </Link>
        }
      />
      <StepNav steps={steps} />
      <Card className="border-brand/30 bg-brand-soft/40 text-sm">
        <strong>Private.</strong> Only parents can open these pages. Students never see your story, the documents or the case, and none of it
        is in the shared timeline. It is read only to build your case{caseAutoEnabled() ? " (through Claude, Anthropic's AI)" : " (in a review session)"}.
      </Card>
      {children}
    </div>
  );
}
