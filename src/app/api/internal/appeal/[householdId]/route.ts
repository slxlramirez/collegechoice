import { saveAppealPlan } from "@/lib/appeal";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** Stores a plan written in a session (deploy/appeal.sh apply). Body: AppealPlan JSON. Server-local only. */
export async function POST(req: Request, ctx: RouteContext<"/api/internal/appeal/[householdId]">) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const { householdId } = await ctx.params;
  const res = await saveAppealPlan(householdId, await req.json().catch(() => null), "session");
  return res.ok ? Response.json({ ok: true, schools: res.plan.schools.length, scholarships: res.plan.scholarships.length }) : Response.json(res, { status: 400 });
}
