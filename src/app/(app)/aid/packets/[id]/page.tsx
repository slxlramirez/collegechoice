import Link from "next/link";
import { notFound } from "next/navigation";
import { requireParent } from "@/lib/auth";
import { docTitle } from "@/lib/file-vault";
import { shortDate } from "@/lib/format";
import { HEALTH_DOCS } from "@/lib/packet-schema";
import { loadPacket, usualGreeting } from "@/lib/packets";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/brand";
import { Kicker, fileSize } from "../../special-circumstances/shared";
import { removePacket, setPacketSent } from "../actions";
import { PacketEditor } from "../forms";

export const metadata = { title: "Packet · Keep Your Kidneys" };

export default async function PacketPage({ params }: PageProps<"/aid/packets/[id]">) {
  const me = await requireParent();
  const { id } = await params;
  const found = await loadPacket(me.householdId, id);
  if (!found) notFound();
  const { packet: p, files } = found;
  const r = p.row;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Packet · Parents only"
        title={p.name}
        aside={
          <Link href="/aid/packets" className="text-sm font-medium text-muted hover:text-ink">
            ← Packets
          </Link>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <PacketEditor
          key={r.id}
          school={r.kind === "school"}
          shared={p.shared}
          packet={{
            id: r.id,
            name: p.name,
            voice: r.voice,
            withLetter: r.withLetter,
            greeting: r.greeting,
            usualGreeting: usualGreeting(r.kind),
            subject: p.letter.subject,
            body: p.letter.body,
            charLimit: r.charLimit ? String(r.charLimit) : "",
            pageLimit: r.pageLimit ? String(r.pageLimit) : "",
            notes: r.notes,
            documents: p.documents.map((d) => ({ fileId: d.file.id, pages: d.pages })),
          }}
          docs={files.map((f) => ({ id: f.id, title: docTitle(f), pages: f.pages, size: fileSize(f.size), health: HEALTH_DOCS.includes(f.docType), numbersCovered: f.numbersCovered }))}
        />
        <div className="space-y-4 lg:sticky lg:top-6">
          <Card className="space-y-3 !p-5 text-sm">
            <Kicker>Before you send it</Kicker>
            {p.problems.length === 0 && <p className="font-semibold text-good">Nothing left to settle. Read it through and sign the letter.</p>}
            {p.problems.length > 0 && (
              <ul className="list-disc space-y-1.5 pl-5">
                {p.problems.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
            {p.notes.map((x) => (
              <p key={x} className="rounded-xl bg-accent-soft p-3">
                {x}
              </p>
            ))}
            <p className="text-xs text-muted">Checked against what&apos;s saved.</p>
            <form action={setPacketSent} className="border-t border-line pt-3">
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="sent" value={r.sentOn ? "0" : "1"} />
              {r.sentOn && <span className="font-semibold text-good">Sent {shortDate(r.sentOn)}. </span>}
              <button type="submit" className="font-semibold text-brand hover:underline">
                {r.sentOn ? "Not sent after all" : "I sent it today ✓"}
              </button>
            </form>
          </Card>
          {(p.about.length > 0 || p.link) && (
            <Card className="space-y-3 !p-5 text-sm">
              <Kicker>To word it by</Kicker>
              {p.about.map((a) => (
                <div key={a.label}>
                  <p className="font-medium">{a.label}</p>
                  <p className="text-muted">{a.value}</p>
                </div>
              ))}
              {p.link && (
                <a href={p.link.url} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
                  {p.link.label} ↗
                </a>
              )}
            </Card>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Delete this packet</summary>
            <form action={removePacket} className="mt-2 space-y-2">
              <input type="hidden" name="id" value={r.id} />
              <p className="text-muted">Its letter and notes go. Your documents and shared letters stay.</p>
              <button type="submit" className="rounded-lg border border-danger px-3 py-2 text-xs font-semibold text-danger">
                Delete it
              </button>
            </form>
          </details>
        </div>
      </div>
    </div>
  );
}
