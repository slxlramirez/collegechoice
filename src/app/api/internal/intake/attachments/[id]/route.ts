import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** One attachment's bytes, for a reader (deploy/intake.sh attachment). Server-local only. */
export async function GET(req: Request, ctx: RouteContext<"/api/internal/intake/attachments/[id]">) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const db = await getDb();
  const f = await db.query.intakeAttachments.findFirst({ where: eq(schema.intakeAttachments.id, id) });
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.contentType } });
}
