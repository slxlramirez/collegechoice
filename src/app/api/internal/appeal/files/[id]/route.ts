import { fileForReview } from "@/lib/file-vault";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** One file's bytes, for a reader in a session (deploy/appeal.sh file). Packet-only files are a 404. Server-local only. */
export async function GET(req: Request, ctx: RouteContext<"/api/internal/appeal/files/[id]">) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const f = await fileForReview(id);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.contentType, "Cache-Control": "no-store" } });
}
