import { desc, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { caseContext } from "@/lib/appeal-case";
import { CASE_INSTRUCTIONS } from "@/lib/appeal-case-ai";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/**
 * Households waiting for their special-circumstances case to be built (deploy/appeal.sh
 * case-pending): the story, answers, file list (download each with deploy/appeal.sh file),
 * colleges, the catalog to pick from, the instructions and the last case. Server-local only.
 */
export async function GET(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const waiting = await db.query.appealPackets.findMany({ where: isNotNull(schema.appealPackets.caseRequestedAt), orderBy: [desc(schema.appealPackets.caseRequestedAt)] });
  const out = [];
  for (const p of waiting) {
    out.push({
      householdId: p.householdId,
      requestedAt: p.caseRequestedAt,
      context: await caseContext(p.householdId),
      instructions: CASE_INSTRUCTIONS,
      schema: "AppealCaseSchema in src/lib/appeal-case-schema.ts",
    });
  }
  return Response.json({ cases: out });
}
