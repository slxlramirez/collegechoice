import { getCurrentUser } from "@/lib/auth";
import { docTitle, logFiles, openSharedFile } from "@/lib/file-vault";

// A document a parent shared for scholarship applications (a redacted tax return, say): anyone in
// its family may download it, the student included. Nothing else in the vault is reachable here,
// and every download is written to the log the parents see.
export async function GET(_req: Request, ctx: RouteContext<"/scholarships/documents/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Not found", { status: 404 });
  const f = await openSharedFile(user.householdId, id);
  if (!f) return new Response("Not found", { status: 404 });
  await logFiles(user.householdId, "opened", [docTitle(f)], { userId: user.id, detail: "downloaded for a scholarship" });
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.contentType,
      "Content-Disposition": `attachment; filename="${f.filename.replace(/[^\x20-\x7e]|["\\]/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
