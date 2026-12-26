import { getCurrentUser } from "@/lib/auth";
import { docTitle, logFiles, openFile } from "@/lib/file-vault";

// One of the family's documents: parents of its household only. A download, or with ?view=1 shown in
// the browser, which leaves no copy in the Downloads folder.
export async function GET(req: Request, ctx: RouteContext<"/aid/special-circumstances/files/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || user.role !== "parent") return new Response("Not found", { status: 404 });
  const f = await openFile(user.householdId, id);
  if (!f) return new Response("Not found", { status: 404 });
  const view = new URL(req.url).searchParams.get("view") === "1";
  await logFiles(user.householdId, "opened", [docTitle(f)], { userId: user.id, detail: view ? "" : "downloaded" });
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.contentType,
      "Content-Disposition": `${view ? "inline" : "attachment"}; filename="${f.filename.replace(/[^\x20-\x7e]|["\\]/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
