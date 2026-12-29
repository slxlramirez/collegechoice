import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/brand";
import { requireUser } from "@/lib/auth";
import { loadGamePlan } from "@/lib/game-plan";
import { STEP_PHASES, stepDef, stepsFor } from "@/lib/game-plan-catalog";
import { templateFor } from "@/lib/plan-templates";
import { Walk, type WalkStep } from "./walk";

export const metadata = { title: "Build a school's plan · Keep Your Kidneys" };

export default async function WalkPage({ params }: PageProps<"/plan/schools/[id]/walk">) {
  const { id } = await params;
  const user = await requireUser();
  const plan = (await loadGamePlan(user.householdId)).find((p) => p.id === id);
  if (!plan) notFound();
  const tpl = templateFor(plan);
  const steps: WalkStep[] = plan.steps
    .filter((s) => s.tasks.filter((t) => !t.done).length <= 1)
    .map((s) => ({
      key: s.key,
      phase: STEP_PHASES.find((p) => p.key === s.phase)!.title,
      title: s.title,
      what: s.what,
      state: s.state,
      due: s.due,
      start: s.startSet ? s.start : null,
      firm: s.firm,
      owner: s.owner,
      prep: stepDef(s.key)!.prep,
      hint: s.suggested,
      found: tpl?.steps[s.key] ?? null,
    }));
  const applies = new Set(stepsFor(plan.status, plan.css).map((d) => d.from));
  const have = new Set([...plan.steps.flatMap((s) => s.tasks), ...plan.others].map((t) => t.title.toLowerCase()));
  const waiting = new Set(plan.expects.map((e) => e.title.toLowerCase()));
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link href={`/schools/${plan.id}#game-plan`} className="hover:underline">
            ← {plan.name} timeline
          </Link>
        }
        title="Build the plan"
        lede={`One step at a time for ${plan.name}: when it's due, when to begin, and who does it. Each answer is saved as you go, so you can stop anywhere.`}
      />
      <Walk
        schoolId={plan.id}
        school={plan.name}
        steps={steps}
        expects={plan.expects.filter((e) => !e.heardOn).map((e) => ({ id: e.id, title: e.title, from: e.from, to: e.to }))}
        found={
          tpl
            ? {
                entering: tpl.entering,
                extras: tpl.extras.filter((x) => applies.has(x.from) && !have.has(x.title.toLowerCase())).map((x) => ({ title: x.title, due: x.due })),
                expects: tpl.expects.filter((e) => !waiting.has(e.title.toLowerCase())).map((e) => ({ title: e.title, from: e.from, to: e.to })),
              }
            : null
        }
      />
    </div>
  );
}
