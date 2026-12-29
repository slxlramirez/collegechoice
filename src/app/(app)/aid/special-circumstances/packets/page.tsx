import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { PROOFS } from "@/lib/aid-catalog";
import { docTitle, listFiles, recentFileEvents, vaultReady, type FileAction } from "@/lib/file-vault";
import { shortDate } from "@/lib/format";
import { loadPackets, packetTargets, sharedLetters, type PacketView } from "@/lib/packets";
import { Button, Card, Input, Select } from "@/components/ui";
import { SectionTitle } from "@/components/brand";
import { BASE, fileSize, when } from "../shared";
import { removeAllDocuments, removeDocument, startPacket } from "./actions";
import { DocumentForm, UploadDocument } from "./forms";

export const metadata = { title: "Packets · Special circumstances · Keep Your Kidneys" };

const ACTION: Record<FileAction, string> = { added: "Added", opened: "Opened", packet: "Put in a packet", read: "Read", removed: "Deleted", expired: "Deleted on its date" };
const KIND = { school: "School", scholarship: "Scholarship", other: "Other" } as const;

function PacketCard({ p }: { p: PacketView }) {
  const n = p.documents.length;
  return (
    <Link href={`/aid/special-circumstances/packets/${p.row.id}`} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/40">
      <span className="flex items-start justify-between gap-3">
        <span className="font-semibold">{p.name}</span>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.row.sentOn ? "bg-brand-soft text-ink" : p.problems.length ? "bg-accent-soft text-accent" : "bg-good-soft text-good"}`}>
          {p.row.sentOn ? `Sent ${shortDate(p.row.sentOn)}` : p.problems.length ? `${p.problems.length} to settle` : "Ready"}
        </span>
      </span>
      <span className="text-sm text-muted">
        {KIND[p.row.kind]} · {p.row.withLetter ? (p.letter.tailored ? "tailored letter" : "shared letter") : "no letter"} · {n} document{n === 1 ? "" : "s"}
      </span>
    </Link>
  );
}

// Parents only: every packet, the letters they start from, and the documents they draw on.
export default async function PacketsPage() {
  const me = await requireParent();
  const [packets, targets, letters, files, events] = await Promise.all([
    loadPackets(me.householdId),
    packetTargets(me.householdId),
    sharedLetters(me.householdId),
    listFiles(me.householdId),
    recentFileEvents(me.householdId),
  ]);
  const types = PROOFS.map((p) => ({ key: p.key, label: p.label }));
  const anyScholarship = targets.tracked.length + targets.needBased.length + targets.otherScholarships.length > 0;
  const groups = [
    { label: "On your board", items: targets.tracked },
    { label: "Need-based", items: targets.needBased },
    { label: "Others", items: targets.otherScholarships },
  ].filter((g) => g.items.length);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-2xl text-sm text-muted">
          A letter worded for one school or scholarship, the documents you pick for it, and one PDF to send. You can start here even if the
          earlier steps aren&apos;t done. Nothing is sent from the app.
        </p>
        <Link href={`${BASE}/schools`} className="text-sm font-semibold text-brand hover:underline">
          What to ask each school →
        </Link>
      </div>

      <section>
        <SectionTitle count={packets.length}>Your packets</SectionTitle>
        {packets.length > 0 && (
          <div className="mb-4 grid gap-4 md:grid-cols-2">
            {packets.map((p) => (
              <PacketCard key={p.row.id} p={p} />
            ))}
          </div>
        )}
        <Card className="grid gap-5 lg:grid-cols-3">
          {targets.schools.length > 0 && (
            <form action={startPacket} className="space-y-2">
              <input type="hidden" name="kind" value="school" />
              <Select name="target" aria-label="School">
                {targets.schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Button type="submit">Start a school packet</Button>
            </form>
          )}
          {anyScholarship && (
            <form action={startPacket} className="space-y-2">
              <input type="hidden" name="kind" value="scholarship" />
              <Select name="target" aria-label="Scholarship">
                {groups.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.items.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
              <Button type="submit">Start a scholarship packet</Button>
            </form>
          )}
          <form action={startPacket} className="space-y-2">
            <input type="hidden" name="kind" value="other" />
            <Input name="target" required maxLength={160} aria-label="Someone else" placeholder="Not on your lists? Type its name" />
            <Button type="submit" variant="secondary">
              Start a packet
            </Button>
          </form>
        </Card>
      </section>

      <section>
        <SectionTitle>Letters</SectionTitle>
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-sm text-muted">
            Each packet starts from a shared letter, one for schools and one for scholarships. {letters.school.body ? "The school letter is in." : "The school letter isn't written yet."}{" "}
            {letters.scholarship.body ? "The scholarship letter is in." : "The scholarship letter isn't written yet."}
          </p>
          <Link href="/aid/special-circumstances/packets/letters" className="text-sm font-semibold text-brand hover:underline">
            Edit letters and who signs →
          </Link>
        </Card>
      </section>

      <section id="documents" className="scroll-mt-6">
        <SectionTitle count={files.length}>Documents</SectionTitle>
        <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
          <Card className="space-y-4">
            {files.length === 0 && <p className="text-sm text-muted">Nothing here yet.</p>}
            {files.length > 0 && (
              <ul className="divide-y divide-line">
                {files.map((f) => (
                  <li key={f.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <a href={`/aid/special-circumstances/files/${f.id}?view=1`} target="_blank" rel="noreferrer" className="font-medium hover:text-brand">
                          {docTitle(f)}
                        </a>
                        <p className="text-xs text-muted">
                          {[f.pages ? `${f.pages} page${f.pages === 1 ? "" : "s"}` : null, fileSize(f.size), f.expiresOn ? `deletes ${shortDate(f.expiresOn)}` : "kept until you delete it"].filter(Boolean).join(" · ")}
                        </p>
                        <p className="text-xs">
                          {f.numbersCovered ? <span className="text-good">Numbers blacked out</span> : <span className="font-semibold text-danger">Numbers not checked</span>}
                          <span className="text-muted"> · {f.packetOnly ? "Packets only" : "Also read for your case"}</span>
                          {f.sharedWithStudent && <span className="text-brand"> · Shared for scholarships</span>}
                        </p>
                      </div>
                      <form action={removeDocument}>
                        <input type="hidden" name="id" value={f.id} />
                        <button type="submit" className="text-xs text-muted hover:text-danger" aria-label={`Delete ${docTitle(f)}`}>
                          Delete
                        </button>
                      </form>
                    </div>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs font-semibold text-brand">Change</summary>
                      <div className="mt-3 rounded-xl bg-paper p-4">
                        <DocumentForm types={types} doc={{ id: f.id, title: f.title, docType: f.docType, numbersCovered: f.numbersCovered, packetOnly: f.packetOnly, sharedWithStudent: f.sharedWithStudent, expiresOn: f.expiresOn ?? "" }} />
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="space-y-4">
            <Card className="space-y-4">
              <p className="font-semibold">Add a document</p>
              {vaultReady() ? (
                <UploadDocument types={types} />
              ) : (
                <p className="text-sm text-danger">Document storage isn&apos;t switched on yet. It needs its encryption key on the server first.</p>
              )}
              <p className="text-xs text-muted">
                PDF, PNG or JPG, up to 15 MB. Black numbers out with a real redaction tool (in Preview on a Mac: Tools &gt; Redact). A black box drawn on top can be lifted off.
              </p>
            </Card>
            <Card className="space-y-3 text-sm">
              <p className="font-semibold">How these are kept</p>
              <ul className="list-disc space-y-1.5 pl-5 text-muted">
                <li>Only parents in your family can open them here. Students can&apos;t see this page.</li>
                <li>They&apos;re encrypted, and the key is kept apart from the database and its backups. Whoever runs the server could still get at them.</li>
                <li>AI never reads a document marked &ldquo;Packets only&rdquo;.</li>
                <li>Each one is deleted a year after you add it, unless you change the date. We email you two weeks before.</li>
                <li>A deleted document stays in encrypted backups for up to 14 days.</li>
              </ul>
              {files.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-xs font-semibold text-danger">Delete all documents</summary>
                  <form action={removeAllDocuments} className="mt-2 space-y-2">
                    <input type="hidden" name="sure" value="1" />
                    <p className="text-muted">This deletes all {files.length} for good. Your letters and packets stay, without their documents.</p>
                    <button type="submit" className="rounded-lg bg-danger px-3 py-2 text-xs font-semibold text-white">
                      Yes, delete them all
                    </button>
                  </form>
                </details>
              )}
            </Card>
          </div>
        </div>
        {events.length > 0 && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-semibold text-brand">Who opened what</summary>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
              {events.map((e) => (
                <li key={e.id} className="flex flex-wrap justify-between gap-x-4 px-3 py-2">
                  <span>
                    <span className="font-medium">{e.what}</span>{" "}
                    <span className="text-muted">
                      {ACTION[e.action]}
                      {e.detail ? ` (${e.detail})` : ""}
                      {e.by ? `, ${e.by}` : ""}
                    </span>
                  </span>
                  <span className="text-xs text-muted">{when(e.at)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
