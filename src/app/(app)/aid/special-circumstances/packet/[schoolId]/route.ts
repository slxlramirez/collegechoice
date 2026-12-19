import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { schoolPackets } from "@/lib/appeal-letter";
import { buildPacketPdf, type PacketFile } from "@/lib/appeal-packet-pdf";

// One school's packet as a PDF: the letter, the snapshot and the proof (or, with ?only=letter, the
// letter alone, for portals that take each document separately). Parents of the household only.
export async function GET(req: Request, ctx: RouteContext<"/aid/special-circumstances/packet/[schoolId]">) {
  const { schoolId } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || user.role !== "parent") return new Response("Not found", { status: 404 });
  const packet = (await schoolPackets(user.householdId)).find((p) => p.school.id === schoolId);
  if (!packet?.letter) return new Response("Not found", { status: 404 });
  const letterOnly = new URL(req.url).searchParams.get("only") === "letter";

  const files: PacketFile[] = [];
  if (!letterOnly) {
    const wanted = packet.enclosures.flatMap((e) => e.files.map((f) => ({ id: f.id, label: e.label })));
    const db = await getDb();
    const rows = wanted.length ? await db.query.appealFiles.findMany({ where: inArray(schema.appealFiles.id, wanted.map((x) => x.id)) }) : [];
    for (const x of wanted) {
      // schoolPackets only lists this household's files; the check is belt and braces
      const row = rows.find((r) => r.id === x.id && r.householdId === user.householdId);
      if (row) files.push({ filename: row.filename, contentType: row.contentType, data: row.data, label: x.label });
    }
  }
  // the letter on its own shouldn't promise enclosures that aren't attached to it
  const { bytes } = await buildPacketPdf({ school: packet.school.name, letter: packet.letter, snapshot: letterOnly ? null : packet.snapshot, files });
  const name = `Special circumstances ${letterOnly ? "letter" : "packet"} - ${packet.school.name}`.replace(/[^\w .()&-]/g, "").slice(0, 120);
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}.pdf"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
