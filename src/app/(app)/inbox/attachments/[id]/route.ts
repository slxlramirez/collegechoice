import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";

// An intake attachment, for members of the household it belongs to. Always a download.
export async function GET(_req: Request, ctx: RouteContext<"/inbox/attachments/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [row] = await db
    .select({ f: schema.intakeAttachments })
    .from(schema.intakeAttachments)
    .innerJoin(schema.intakeItems, eq(schema.intakeItems.id, schema.intakeAttachments.itemId))
    .where(and(eq(schema.intakeAttachments.id, id), eq(schema.intakeItems.householdId, user.householdId)));
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.f.data), {
    headers: {
      "Content-Type": row.f.contentType,
      "Content-Disposition": `attachment; filename="${row.f.filename.replace(/["\\\r\n]/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
