import { asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { householdContext } from "@/lib/intake";
import { INTAKE_INSTRUCTIONS } from "@/lib/intake-ai";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** Pending intake items with what a reader needs (deploy/intake.sh pending). Server-local only. */
export async function GET(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const items = await db.query.intakeItems.findMany({
    where: inArray(schema.intakeItems.status, ["pending", "failed"]),
    orderBy: [asc(schema.intakeItems.receivedAt)],
  });
  const out = [];
  for (const it of items) {
    const files = await db
      .select({ id: schema.intakeAttachments.id, filename: schema.intakeAttachments.filename, contentType: schema.intakeAttachments.contentType, size: schema.intakeAttachments.size })
      .from(schema.intakeAttachments)
      .where(eq(schema.intakeAttachments.itemId, it.id));
    out.push({
      id: it.id,
      source: it.source,
      from: it.fromAddress,
      subject: it.subject,
      receivedAt: it.receivedAt,
      status: it.status,
      note: it.note,
      body: it.body,
      attachments: files,
      household: await householdContext(it.householdId),
    });
  }
  return Response.json({ instructions: INTAKE_INSTRUCTIONS, items: out });
}
