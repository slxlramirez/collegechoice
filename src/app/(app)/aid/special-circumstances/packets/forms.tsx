"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { fillName, parsePages, type LetterKind, type PacketDoc } from "@/lib/packet-schema";
import { Button, Input, Select } from "@/components/ui";
import { saveDocument, saveLetterForm, savePacketForm, saveSignerForm, uploadDocuments, type PacketState } from "./actions";

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const fieldLabel = "mb-1 block text-sm font-medium";
const idle: PacketState = { status: "idle" };

/**
 * For onSubmit. A form given to `action` is reset by React once it's done, which puts selects back to
 * what they first showed and empties an upload form that was refused. This leaves the fields alone.
 */
const submitTo = (action: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  startTransition(() => action(fd));
};

function Status({ state }: { state: PacketState }) {
  if (state.status === "idle") return null;
  const tone = state.status === "saved" ? "text-good" : state.status === "warning" ? "text-accent" : "text-danger";
  return (
    <p role="status" className={`text-sm ${tone}`}>
      {state.message}
    </p>
  );
}

export type DocTypeOption = { key: string; label: string };

function TypeSelect({ types, value }: { types: DocTypeOption[]; value: string }) {
  return (
    <Select name="docType" defaultValue={value} aria-label="Kind of document">
      {types.map((t) => (
        <option key={t.key} value={t.key}>
          {t.label}
        </option>
      ))}
    </Select>
  );
}

export function UploadDocument({ types }: { types: DocTypeOption[] }) {
  const [state, action, pending] = useActionState(uploadDocuments, idle);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved" || state.status === "warning") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} onSubmit={submitTo(action)} className="space-y-3">
      <div className="grid items-end gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={fieldLabel}>Kind of document</span>
          <TypeSelect types={types} value="tax_return" />
        </label>
        <label className="block">
          <span className={fieldLabel}>Name for the enclosure list</span>
          <Input name="title" maxLength={120} placeholder="2025 Form 1040" />
        </label>
      </div>
      <input
        type="file"
        name="files"
        required
        aria-label="File"
        accept="application/pdf,image/png,image/jpeg"
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-sm file:font-semibold hover:file:bg-paper"
      />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="numbersCovered" value="1" className="mt-1" />
        <span>I checked: Social Security numbers (all but the last four digits) and bank account numbers are blacked out.</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="sharedWithStudent" value="1"  className="mt-1" />
        <span>Share for scholarship applications: your student can download it from Scholarships. Each download shows in the log below.</span>
      </label>
      <Status state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Encrypting…" : "Add document"}
      </Button>
    </form>
  );
}

export function DocumentForm({ doc, types }: { doc: { id: string; title: string; docType: string; numbersCovered: boolean; packetOnly: boolean; sharedWithStudent: boolean; expiresOn: string }; types: DocTypeOption[] }) {
  const [state, action, pending] = useActionState(saveDocument, idle);
  return (
    <form onSubmit={submitTo(action)} className="space-y-3">
      <input type="hidden" name="id" value={doc.id} />
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className={fieldLabel}>Name</span>
          <Input name="title" defaultValue={doc.title} maxLength={120} />
        </label>
        <label className="block">
          <span className={fieldLabel}>Kind</span>
          <TypeSelect types={types} value={doc.docType} />
        </label>
        <label className="block">
          <span className={fieldLabel}>Delete it on</span>
          <Input type="date" name="expiresOn" defaultValue={doc.expiresOn} />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="numbersCovered" value="1" defaultChecked={doc.numbersCovered} className="mt-1" />
        <span>Social Security and account numbers are blacked out</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="packetOnly" value="1" defaultChecked={doc.packetOnly} className="mt-1" />
        <span>For packets only. Unticked, it&apos;s also read to build your Special circumstances case, by Claude or in a review.</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="sharedWithStudent" value="1" defaultChecked={doc.sharedWithStudent} className="mt-1" />
        <span>Share for scholarship applications: your student can download it from Scholarships. Each download shows in the log below.</span>
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function SharedLetterForm({ kind, subject, body, drafted }: { kind: LetterKind; subject: string; body: string; drafted: { subject: string; body: string } | null }) {
  const [state, action, pending] = useActionState(saveLetterForm, idle);
  const [s, setS] = useState(subject);
  const [b, setB] = useState(body);
  return (
    <form onSubmit={submitTo(action)} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />
      <label className="block">
        <span className={fieldLabel}>Reference line</span>
        <Input name="subject" value={s} onChange={(e) => setS(e.target.value)} maxLength={200} />
      </label>
      <label className="block">
        <span className={fieldLabel}>Letter</span>
        <textarea name="body" rows={16} maxLength={12000} value={b} onChange={(e) => setB(e.target.value)} className={area} placeholder="Paste or write it here, with a blank line between paragraphs." />
        <span className="mt-1 block text-xs text-muted">Only the paragraphs. Write {"{name}"} where the school or scholarship&apos;s name goes. {b.length.toLocaleString("en-US")} characters.</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        {drafted && !b.trim() && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setS(drafted.subject);
              setB(drafted.body);
            }}
          >
            Start from my drafted letter
          </Button>
        )}
        <Status state={state} />
      </div>
    </form>
  );
}

export function SignerForm({ signers, student, address, phone, email }: { signers: string; student: string; address: string; phone: string; email: string }) {
  const [state, action, pending] = useActionState(saveSignerForm, idle);
  return (
    <form onSubmit={submitTo(action)} className="grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className={fieldLabel}>Parents, as you&apos;d sign</span>
        <Input name="signers" defaultValue={signers} maxLength={120} />
      </label>
      <label className="block">
        <span className={fieldLabel}>Student, as on the applications</span>
        <Input name="student" defaultValue={student} maxLength={120} />
      </label>
      <label className="block sm:col-span-2">
        <span className={fieldLabel}>Mailing address</span>
        <textarea name="address" rows={2} maxLength={300} defaultValue={address} className={area} placeholder={"Street\nCity, State ZIP"} />
      </label>
      <label className="block">
        <span className={fieldLabel}>Phone</span>
        <Input name="phone" defaultValue={phone} maxLength={40} />
      </label>
      <label className="block">
        <span className={fieldLabel}>Email</span>
        <Input name="email" type="email" defaultValue={email} maxLength={200} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Status state={state} />
      </div>
    </form>
  );
}

export type EditorDoc = { id: string; title: string; pages: number | null; size: string; health: boolean; numbersCovered: boolean };
export type EditorPacket = {
  id: string;
  name: string;
  voice: "parents" | "student";
  withLetter: boolean;
  greeting: string;
  usualGreeting: string;
  subject: string;
  body: string;
  charLimit: string;
  pageLimit: string;
  notes: string;
  documents: PacketDoc[];
};

/** One packet: its letter, its documents, and the download. The download uses what's saved, so unsaved changes hold it back. */
export function PacketEditor({ packet, shared, docs, school }: { packet: EditorPacket; shared: { subject: string; body: string }; docs: EditorDoc[]; school: boolean }) {
  const [state, action, pending] = useActionState(savePacketForm, idle);
  const [p, setP] = useState(packet);
  const [saved, setSaved] = useState(packet);
  const [sending, setSending] = useState(packet);
  const [seen, setSeen] = useState(state);
  // what was sent is what's saved, even if they kept typing meanwhile
  if (state !== seen) {
    setSeen(state);
    if (state.status === "saved") setSaved(sending);
  }
  const set = <K extends keyof EditorPacket>(k: K, v: EditorPacket[K]) => setP((x) => ({ ...x, [k]: v }));
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);

  const chars = fillName(p.body, p.name).length;
  const charMax = Number(p.charLimit) || 0;
  const picked = p.documents.flatMap((d) => {
    const doc = docs.find((x) => x.id === d.fileId);
    return doc ? [{ ...d, doc, count: doc.pages == null ? null : (parsePages(d.pages, doc.pages)?.length ?? null) }] : [];
  });
  const rest = docs.filter((d) => !p.documents.some((x) => x.fileId === d.id));
  const pageCount = picked.reduce((t, d) => t + (d.count ?? 0), 0);
  const pageMax = Number(p.pageLimit) || 0;
  const follows = p.body === shared.body && p.subject === shared.subject;
  const move = (i: number) => {
    const next = [...p.documents];
    const at = next.findIndex((x) => x.fileId === picked[i].fileId);
    const above = next.findIndex((x) => x.fileId === picked[i - 1].fileId);
    [next[above], next[at]] = [next[at], next[above]];
    set("documents", next);
  };
  const empty = !(p.withLetter && p.body.trim()) && picked.length === 0;

  return (
    <form
      onSubmit={(e) => {
        setSending(p);
        submitTo(action)(e);
      }}
      className="space-y-6"
    >
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="documents" value={JSON.stringify(picked.map(({ fileId, pages }) => ({ fileId, pages })))} />

      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-xl font-bold">The letter</h3>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="withLetter" value="1" checked={p.withLetter} onChange={(e) => set("withLetter", e.target.checked)} />
            Put it in the PDF
          </label>
        </div>
        <p className="text-sm text-muted">
          {follows ? "This is your shared letter. Change anything here and only this packet changes." : "Tailored. Changes to the shared letter don't reach this packet."}{" "}
          {!follows && (
            <button type="button" className="font-semibold text-brand hover:underline" onClick={() => setP((x) => ({ ...x, body: shared.body, subject: shared.subject }))}>
              Go back to the shared letter
            </button>
          )}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={fieldLabel}>Written by</span>
            <Select name="voice" value={p.voice} onChange={(e) => set("voice", e.target.value === "student" ? "student" : "parents")}>
              <option value="parents">Parents</option>
              <option value="student">Student</option>
            </Select>
          </label>
          <label className="block">
            <span className={fieldLabel}>Greeting</span>
            <Input name="greeting" value={p.greeting} onChange={(e) => set("greeting", e.target.value)} placeholder={p.usualGreeting} maxLength={200} />
          </label>
        </div>
        <label className="block">
          <span className={fieldLabel}>Reference line</span>
          <Input name="subject" value={p.subject} onChange={(e) => set("subject", e.target.value)} maxLength={200} />
        </label>
        <label className="block">
          <span className={fieldLabel}>Letter</span>
          <textarea name="body" rows={18} maxLength={12000} value={p.body} onChange={(e) => set("body", e.target.value)} className={area} />
        </label>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="block text-sm">
            <span className={fieldLabel}>Character limit, if there is one</span>
            <Input name="charLimit" inputMode="numeric" value={p.charLimit} onChange={(e) => set("charLimit", e.target.value.replace(/\D/g, ""))} className="!w-32 !py-2" placeholder="None" />
          </label>
          <div className="flex items-center gap-4 text-sm">
            <span className={charMax && chars > charMax ? "font-semibold text-danger" : "text-muted"}>
              {chars.toLocaleString("en-US")}
              {charMax ? ` of ${charMax.toLocaleString("en-US")}` : ""} characters
            </span>
            <CopyButton text={fillName(p.body, p.name)} />
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div>
          <h3 className="font-display text-xl font-bold">Documents in this packet</h3>
          <p className="mt-1 text-sm text-muted">Only what&apos;s listed here goes out, in this order. To send part of one, give its pages.</p>
        </div>
        {picked.length > 0 ? (
          <ol className="divide-y divide-line rounded-xl border border-line">
            {picked.map((d, i) => (
              <li key={d.fileId} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">{d.doc.title}</span>
                  <DocTags doc={d.doc} />
                </span>
                <span className="flex items-center gap-3">
                  {(d.doc.pages ?? 0) > 1 && (
                    <label className="flex items-center gap-2 text-xs text-muted">
                      Pages
                      <Input
                        value={d.pages}
                        onChange={(e) => set("documents", p.documents.map((x) => (x.fileId === d.fileId ? { ...x, pages: e.target.value } : x)))}
                        placeholder={`All ${d.doc.pages}`}
                        aria-label={`Pages of ${d.doc.title}`}
                        className={`!w-24 !px-2 !py-1.5 text-sm ${d.count == null ? "!border-danger" : ""}`}
                      />
                    </label>
                  )}
                  {i > 0 && (
                    <button type="button" onClick={() => move(i)} className="text-xs text-muted hover:text-ink" aria-label={`Move ${d.doc.title} up`}>
                      Up
                    </button>
                  )}
                  <button type="button" onClick={() => set("documents", p.documents.filter((x) => x.fileId !== d.fileId))} className="text-xs text-muted hover:text-danger" aria-label={`Take out ${d.doc.title}`}>
                    Take out
                  </button>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">None yet. {docs.length ? "Add them from the list below." : "Upload them on the Packets page first."}</p>
        )}
        {rest.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium">Your other documents</p>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {rest.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block">{d.title}</span>
                    <DocTags doc={d} />
                  </span>
                  <button type="button" onClick={() => set("documents", [...p.documents, { fileId: d.id, pages: "" }])} className="shrink-0 text-sm font-semibold text-brand hover:underline" aria-label={`Add ${d.title}`}>
                    Add
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="block text-sm">
            <span className={fieldLabel}>Page limit for documents, if there is one</span>
            <Input name="pageLimit" inputMode="numeric" value={p.pageLimit} onChange={(e) => set("pageLimit", e.target.value.replace(/\D/g, ""))} className="!w-32 !py-2" placeholder="None" />
          </label>
          <span className={`text-sm ${pageMax && pageCount > pageMax ? "font-semibold text-danger" : "text-muted"}`}>
            {pageCount}
            {pageMax ? ` of ${pageMax}` : ""} page{(pageMax || pageCount) === 1 ? "" : "s"}
          </span>
        </div>
      </section>

      <section className="space-y-2 rounded-2xl border border-line bg-surface p-6">
        <label className="block">
          <span className={fieldLabel}>Your notes on sending this one</span>
          <textarea name="notes" rows={3} maxLength={4000} value={p.notes} onChange={(e) => set("notes", e.target.value)} className={area} placeholder={school ? "Which form or portal, who you spoke to, what they asked for" : "Where it's submitted, who to ask"} />
        </label>
        <p className="text-xs text-muted">Never printed in the packet.</p>
      </section>

      <div className="sticky bottom-0 -mx-2 flex flex-wrap items-center gap-3 border-t border-line bg-paper px-2 py-3">
        <Button type="submit" variant={dirty ? "primary" : "secondary"} disabled={pending || !dirty}>
          {pending ? "Saving…" : dirty ? "Save" : "Saved"}
        </Button>
        {dirty || empty ? (
          <span className="text-sm text-muted">{dirty ? "Save to download it." : "Add a letter or a document to download it."}</span>
        ) : (
          <>
            <a href={`/aid/special-circumstances/packets/${p.id}/pdf`} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink hover:opacity-90">
              Download the packet (PDF)
            </a>
            {p.body.trim() && (
              <a href={`/aid/special-circumstances/packets/${p.id}/pdf?only=letter`} className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-paper">
                Letter only
              </a>
            )}
          </>
        )}
        {state.status === "error" && <Status state={state} />}
      </div>
    </form>
  );
}

function DocTags({ doc }: { doc: EditorDoc }) {
  return (
    <span className="text-xs text-muted">
      {[doc.pages ? `${doc.pages} page${doc.pages === 1 ? "" : "s"}` : null, doc.size].filter(Boolean).join(" · ")}
      {doc.health && <span className="font-semibold text-accent"> · Health</span>}
      {!doc.numbersCovered && <span className="font-semibold text-danger"> · Numbers not checked</span>}
    </span>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="font-semibold text-brand hover:underline"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? "Copied" : "Copy the text"}
    </button>
  );
}
