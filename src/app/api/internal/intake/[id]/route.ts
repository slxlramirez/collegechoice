import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { applyIntake, confirmIntake, ignoreIntake } from "@/lib/intake";
import { previewIntakeWithAI, readIntakeWithAI } from "@/lib/intake-ai";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/**
 * Apply a reader's actions to one item, ignore it, or preview what the API model would do with it
 * without applying anything (deploy/intake.sh apply|ignore|preview). Server-local only.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/internal/intake/[id]">) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { op?: string; actions?: unknown; reason?: string } | null;
  if (body?.op === "apply") {
    const res = await applyIntake(id, body.actions, "session");
    return Response.json(res, { status: res.ok ? 200 : 400 });
  }
  if (body?.op === "amend") {
    const res = await applyIntake(id, body.actions, "session", { amend: true });
    return Response.json(res, { status: res.ok ? 200 : 400 });
  }
  if (body?.op === "ignore") {
    const reason = body.reason || "Nothing in it to update.";
    const ok = await ignoreIntake(id, reason);
    if (ok) {
      const item = await (await getDb()).query.intakeItems.findFirst({ where: eq(schema.intakeItems.id, id) });
      if (item) await confirmIntake(item, { summary: reason, applied: [], already: [], undated: 0 });
    }
    return Response.json({ ok }, { status: ok ? 200 : 404 });
  }
  if (body?.op === "preview") {
    try {
      return Response.json({ ok: true, ...(await previewIntakeWithAI(id)) });
    } catch (err) {
      return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
    }
  }
  if (body?.op === "read") {
    // Read a failed item again through the API, as if it had just arrived (the sender gets the reply).
    const db = await getDb();
    const rows = await db.update(schema.intakeItems).set({ status: "pending", reason: "" }).where(and(eq(schema.intakeItems.id, id), eq(schema.intakeItems.status, "failed"))).returning({ id: schema.intakeItems.id });
    if (!rows.length) return Response.json({ ok: false, error: "no failed item with that id" }, { status: 400 });
    await readIntakeWithAI(id);
    const item = await db.query.intakeItems.findFirst({ where: eq(schema.intakeItems.id, id) });
    return Response.json({ ok: item?.status !== "failed", status: item?.status, reason: item?.reason, summary: item?.summary, applied: item?.applied, notices: item?.notices });
  }
  return Response.json({ ok: false, error: 'op must be "apply", "amend", "ignore", "preview" or "read"' }, { status: 400 });
}
