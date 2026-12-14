import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { LOAN_RULES } from "@/lib/loan-rules";
import { loadWhatIf } from "@/lib/what-if-data";
import { TYPICAL_COST_CENTS, WEEKLY_ANSWERS, WHAT_IF_MODEL, whatIfAiStatus } from "@/lib/what-if-ai";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/brand";
import { WhatIf } from "./what-if";

export const metadata = { title: "What if · Keep Your Kidneys" };

/**
 * A place to play with the model: the same data as everywhere else (locked facts), with sliders
 * for plans and assumptions. Payback stays the real plan; this is for exploring.
 */
export default async function WhatIfPage() {
  const me = await requireUser();
  const [data, ai] = await Promise.all([loadWhatIf(me), whatIfAiStatus(me)]);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Play with the numbers"
        title="What if"
        lede={
          <>
            Slide the plans and assumptions to see what each school costs, what you&apos;d owe, and what paying it back looks like against
            typical pay. 🔒 marks facts from your data; everything else is a guess you control. Your real plan stays on{" "}
            <Link href="/payback" className="text-brand underline">
              Payback
            </Link>
            .
          </>
        }
      />
      {data.schools.length === 0 ? (
        <Card className="text-muted">Once a school has its cost researched, it shows up here.</Card>
      ) : (
        <WhatIf
          data={data}
          ai={ai}
          aiInfo={{ model: WHAT_IF_MODEL.startsWith("claude-opus") ? "Claude Opus" : WHAT_IF_MODEL, weekly: WEEKLY_ANSWERS, typicalCents: TYPICAL_COST_CENTS }}
          awardYear={LOAN_RULES.awardYear}
        />
      )}
    </div>
  );
}
