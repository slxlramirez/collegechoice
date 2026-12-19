import { saveLetter } from "@/lib/appeal-letter";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** Stores a letter written in a session (deploy/appeal.sh letter-apply). Body: AppealLetter JSON. Server-local only. */
export async function POST(req: Request, ctx: RouteContext<"/api/internal/appeal/letter/[householdId]">) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const { householdId } = await ctx.params;
  const res = await saveLetter(householdId, await req.json().catch(() => null), "session");
  return res.ok ? Response.json({ ok: true, paragraphs: res.letter.body.length, requests: res.letter.requests.length, check: res.letter.check.length }) : Response.json(res, { status: 400 });
}
