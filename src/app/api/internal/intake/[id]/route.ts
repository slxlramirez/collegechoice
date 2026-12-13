import { applyIntake, ignoreIntake } from "@/lib/intake";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** Apply a reader's actions to one item, or ignore it (deploy/intake.sh apply|ignore). Server-local only. */
export async function POST(req: Request, ctx: RouteContext<"/api/internal/intake/[id]">) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { op?: string; actions?: unknown; reason?: string } | null;
  if (body?.op === "apply") {
    const res = await applyIntake(id, body.actions, "session");
    return Response.json(res, { status: res.ok ? 200 : 400 });
  }
  if (body?.op === "ignore") {
    const ok = await ignoreIntake(id, body.reason || "Nothing in it to update.");
    return Response.json({ ok }, { status: ok ? 200 : 404 });
  }
  return Response.json({ ok: false, error: 'op must be "apply" or "ignore"' }, { status: 400 });
}
