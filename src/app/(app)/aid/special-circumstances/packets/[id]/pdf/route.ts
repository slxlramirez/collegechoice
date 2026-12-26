import { getCurrentUser } from "@/lib/auth";
import { packetPdf } from "@/lib/packets";

// One packet as a PDF (?only=letter for the letter alone). Built on request and never stored.
// Parents of the household only.
export async function GET(req: Request, ctx: RouteContext<"/aid/special-circumstances/packets/[id]/pdf">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || user.role !== "parent") return new Response("Not found", { status: 404 });
  const pdf = await packetPdf(user, id, new URL(req.url).searchParams.get("only") === "letter");
  if (!pdf) return new Response("There's nothing in this packet yet.", { status: 404 });
  const name = pdf.name.replace(/[^\w .()&-]/g, "").slice(0, 120);
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}.pdf"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
