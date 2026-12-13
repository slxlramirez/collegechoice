import { internalAllowed } from "@/lib/internal-auth";
import { matchScholarships } from "@/lib/scholarships";

export const dynamic = "force-dynamic";

/** Re-rank a household's open scholarships after an import (deploy/scholarships.sh match). Server-local only. */
export async function POST(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const body = (await req.json().catch(() => null)) as { householdId?: string } | null;
  if (!body?.householdId) return Response.json({ ok: false, error: "householdId required" }, { status: 400 });
  try {
    return Response.json({ ok: true, ...(await matchScholarships(body.householdId)) });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
