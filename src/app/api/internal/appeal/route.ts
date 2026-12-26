import { desc, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { appealContext, getAppeal } from "@/lib/appeal";
import { APPEAL_INSTRUCTIONS } from "@/lib/appeal-ai";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/**
 * Special-circumstances packets waiting for a read (deploy/appeal.sh pending): the notes, the
 * file list (download each with deploy/appeal.sh file), the family's colleges and need-based
 * scholarships, the instructions, and the last plan if there is one. Server-local only.
 */
export async function GET(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const waiting = await db.query.appealPackets.findMany({ where: isNotNull(schema.appealPackets.requestedAt), orderBy: [desc(schema.appealPackets.requestedAt)] });
  const out = [];
  for (const p of waiting) {
    const a = await getAppeal(p.householdId);
    out.push({
      householdId: p.householdId,
      requestedAt: p.requestedAt,
      notes: a.notes,
      files: a.readable.map((f) => ({ id: f.id, filename: f.filename, contentType: f.contentType, docType: f.docType, size: f.size })),
      context: await appealContext(p.householdId),
      previousPlan: a.plan?.data ?? null,
      instructions: APPEAL_INSTRUCTIONS,
      schema: "AppealPlanSchema in src/lib/appeal-schema.ts",
    });
  }
  return Response.json({ packets: out });
}
