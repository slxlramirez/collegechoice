import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { familyLinks, householdContext, lessonsFor, splitForward } from "@/lib/intake";
import { LINK_RULES } from "@/lib/scholarship-links";
import { instructionsWith } from "@/lib/intake-ai";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/**
 * Pending intake items with what a reader needs (deploy/intake.sh pending), or with ?view=recent
 * the last 20 read items with what was applied, for reviewing the reader (deploy/intake.sh recent).
 * Server-local only.
 */
export async function GET(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  if (new URL(req.url).searchParams.get("view") === "recent") {
    const recent = await db.query.intakeItems.findMany({
      where: inArray(schema.intakeItems.status, ["applied", "ignored", "failed", "held"]),
      orderBy: [desc(schema.intakeItems.receivedAt)],
      limit: 20,
    });
    return Response.json({
      items: recent.map((it) => ({
        id: it.id, householdId: it.householdId, from: it.fromAddress, subject: it.subject, status: it.status, reason: it.reason,
        processedBy: it.processedBy, summary: it.summary, applied: it.applied, actions: it.actions, body: it.body.slice(0, 8000),
      })),
    });
  }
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
      // the sender's own words: the paste form's note, plus what they wrote above a forward (<family_note> in the instructions)
      note: [it.note, it.source === "email" ? splitForward(it.body).note : ""].filter((n) => n.trim()).join("\n\n"),
      body: it.body,
      attachments: files,
      // Links the sender typed themselves: scholarships to check and add. Each gets add_scholarship
      // actions ({type, link, scholarship: ScholarshipFinding from src/lib/scholarship-schema.ts}) or one
      // skip_link ({type, link, reason}); the server matches them against the list and adds new ones.
      links: familyLinks(it),
      linkInstructions: familyLinks(it).length ? LINK_RULES : "",
      household: await householdContext(it.householdId),
      instructions: instructionsWith((await lessonsFor(it.householdId)).map((l) => l.text)),
    });
  }
  return Response.json({ items: out });
}
