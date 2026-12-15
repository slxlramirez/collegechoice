import { getCurrentUser } from "@/lib/auth";
import { appealFile } from "@/lib/appeal";

// A file from the special-circumstances packet: parents of its household only. Always a download.
export async function GET(_req: Request, ctx: RouteContext<"/aid/special-circumstances/files/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || user.role !== "parent") return new Response("Not found", { status: 404 });
  const f = await appealFile(user.householdId, id);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.contentType,
      "Content-Disposition": `attachment; filename="${f.filename.replace(/["\\\r\n]/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
