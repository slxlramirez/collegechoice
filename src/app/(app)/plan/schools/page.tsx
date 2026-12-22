import Link from "next/link";
import { PageHeader } from "@/components/brand";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { canRank, loadGamePlan } from "@/lib/game-plan";
import { planChatEnabled } from "@/lib/plan-chat";
import { SchoolPlanCard } from "../plan-parts";
import { PlanTabs } from "../tabs";

export const metadata = { title: "Game plan by school · Keep Your Kidneys" };

export default async function PlanBySchoolPage() {
  const user = await requireUser();
  const [plans, ranks] = await Promise.all([loadGamePlan(user.householdId), canRank(user)]);
  const guide = planChatEnabled();
  const ranked = plans.some((p) => p.rank);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Most wanted first"
        title="Game plan"
        lede="What each school needs from admission to move-in, in the student's order. Everyone in the family sees the same plan and hears when it changes."
        aside={
          guide && plans.length > 0 ? (
            <Link href="/plan/guide" className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
              Work on it with the guide
            </Link>
          ) : undefined
        }
      />
      <PlanTabs active="schools" />
      {plans.length > 0 && !ranked && (
        <p className="rounded-xl border border-line bg-accent-soft px-4 py-2.5 text-sm text-accent">
          {ranks
            ? `The schools aren't in order yet. ${guide ? "The guide can help you sort them, or open one and use the arrows." : "Open one and use the arrows to put the one you want most at the top."}`
            : "The schools aren't in order yet. That part is the student's to set."}
        </p>
      )}
      {plans.length === 0 && (
        <Card className="text-center">
          <p className="font-display text-2xl font-bold">No schools to plan yet.</p>
          <p className="mt-1 text-muted">
            <Link href="/schools" className="font-medium text-brand hover:underline">
              Add a school
            </Link>{" "}
            and its steps show up here.
          </p>
        </Card>
      )}
      <div className="space-y-4">
        {plans.map((p, i) => (
          <SchoolPlanCard key={p.id} plan={p} place={i + 1} open={i === 0} guide={guide} move={ranks ? { first: i === 0, last: i === plans.length - 1 } : null} />
        ))}
      </div>
    </div>
  );
}
