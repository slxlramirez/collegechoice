import { saveCase } from "@/lib/appeal-case";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** Stores a case written in a session (deploy/appeal.sh case-apply). Body: AppealCase JSON. Server-local only. */
export async function POST(req: Request, ctx: RouteContext<"/api/internal/appeal/case/[householdId]">) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const { householdId } = await ctx.params;
  const res = await saveCase(householdId, await req.json().catch(() => null), "session");
  return res.ok ? Response.json({ ok: true, claims: res.case.claims.length, requests: res.case.requests.length, questions: res.case.questions.length }) : Response.json(res, { status: 400 });
}
