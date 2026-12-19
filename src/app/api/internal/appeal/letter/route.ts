import { desc, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { letterContext } from "@/lib/appeal-letter";
import { LETTER_INSTRUCTIONS } from "@/lib/appeal-letter-ai";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/**
 * Households waiting for their special-circumstances letter (deploy/appeal.sh letter-pending): the
 * case it's written from, the story and answers behind it, who is writing, the instructions and
 * the last draft. Server-local only.
 */
export async function GET(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const waiting = await db.query.appealPackets.findMany({ where: isNotNull(schema.appealPackets.letterRequestedAt), orderBy: [desc(schema.appealPackets.letterRequestedAt)] });
  const out = [];
  for (const p of waiting) {
    out.push({
      householdId: p.householdId,
      requestedAt: p.letterRequestedAt,
      context: await letterContext(p.householdId),
      instructions: LETTER_INSTRUCTIONS,
      schema: "AppealLetterSchema in src/lib/appeal-letter-schema.ts",
    });
  }
  return Response.json({ letters: out });
}
