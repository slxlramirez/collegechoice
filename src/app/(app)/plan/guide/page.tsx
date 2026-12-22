import Link from "next/link";
import { PageHeader } from "@/components/brand";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { canRank, loadGamePlan } from "@/lib/game-plan";
import { chatMessages, currentChat, planChatEnabled } from "@/lib/plan-chat";
import { SchoolPlanCard } from "../plan-parts";
import { PlanTabs } from "../tabs";
import { PlanChat } from "./chat";

export const metadata = { title: "Plan guide · Keep Your Kidneys" };

export default async function PlanGuidePage({ searchParams }: PageProps<"/plan/guide">) {
  const user = await requireUser();
  const sp = await searchParams;
  const [plans, ranks, chat] = await Promise.all([loadGamePlan(user.householdId), canRank(user), currentChat(user.id)]);
  const past = chat ? await chatMessages(chat.id) : [];
  const focus = plans.find((p) => p.id === sp.school) ?? null;
  const first = user.name.split(" ")[0];
  const student = user.role === "student";
  const ranked = plans.some((p) => p.rank);
  const on = planChatEnabled();

  const n = plans.length;
  const greeting = student
    ? `Hi ${first}. I'll help you build a game plan for ${n === 1 ? "your school" : `each of your ${n} schools`}: what has to happen, by when, and who does it.\n\n${
        ranked ? "Your schools are in order, so we can go down the list one at a time." : "We'll check where each school stands, put them in order, then go through them one at a time."
      } You can stop whenever you like. Everything saves as we go.`
    : `Hi ${first}. I can tell you where each school's plan stands, add to it, and take down the steps that are yours. Anything saved to the plan is shown to the whole family.`;
  const starters = focus
    ? [`Work on ${focus.name}`, `What's left at ${focus.name}?`, "Start with something else"]
    : student
      ? [ranked ? "Go to my first school" : "Let's get started", "I heard back from a school", "What's due next?"]
      : ["What's due next?", "What's left at each school?", "Add something to the plan"];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="One school at a time" title="Plan guide" />
      <PlanTabs active="guide" />
      {!on || n === 0 ? (
        <Card className="text-center">
          <p className="font-display text-2xl font-bold">{n === 0 ? "Add a school first." : "The guide isn't turned on yet."}</p>
          <p className="mt-1 text-muted">
            {n === 0 ? "Then the guide can help you plan it." : "You can still do everything by hand."}{" "}
            <Link href={n === 0 ? "/schools" : "/plan/schools"} className="font-medium text-brand hover:underline">
              {n === 0 ? "Go to Schools" : "Open the plan by school"}
            </Link>
          </p>
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <PlanChat
            initialId={chat?.id ?? null}
            initial={past.map((m) => ({ role: m.role, text: m.text, changes: m.changes }))}
            greeting={greeting}
            starters={starters}
            schoolId={focus?.id ?? null}
            privacy={
              student
                ? "This is an AI guide. The conversation is saved, your parents can read it, and the family gets a recap of what changes."
                : "This is an AI guide. The conversation is saved and parents can read it. Your student can't, but they see everything saved to the plan."
            }
          />
          <aside aria-label="The plan so far" className="space-y-3 lg:max-h-[min(46rem,max(28rem,calc(100dvh-23rem)))] lg:overflow-y-auto">
            {plans.map((p, i) => (
              <SchoolPlanCard key={p.id} plan={p} place={i + 1} open={focus ? p.id === focus.id : i === 0} compact move={ranks ? { first: i === 0, last: i === n - 1 } : null} />
            ))}
          </aside>
        </div>
      )}
    </div>
  );
}
