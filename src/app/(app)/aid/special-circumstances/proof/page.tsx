import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { getCase, proofChecklist, type ProofItem } from "@/lib/appeal-case";
import { proofDef } from "@/lib/aid-catalog";
import { Card } from "@/components/ui";
import { markProof, removeAppealFile } from "../actions";
import { UploadForm } from "../forms";
import { SectionTitle } from "@/components/brand";
import { BASE, Kicker, NextStep, NoCaseYet } from "../shared";

const STATE: Record<ProofItem["state"], { label: string; cls: string }> = {
  have: { label: "In the packet", cls: "bg-good-soft text-good" },
  requested: { label: "Requested", cls: "bg-accent-soft text-accent" },
  not_needed: { label: "Not needed", cls: "bg-paper text-muted border border-line" },
  missing: { label: "To get", cls: "bg-danger-soft text-danger" },
};

function Mark({ k, mark, children }: { k: string; mark: string; children: string }) {
  return (
    <form action={markProof}>
      <input type="hidden" name="key" value={k} />
      <input type="hidden" name="mark" value={mark} />
      <button type="submit" className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink">
        {children}
      </button>
    </form>
  );
}

// Step 5: the documents that prove each claim, with what each one has to say.
export default async function ProofPage() {
  const me = await requireParent();
  const [appeal, row] = await Promise.all([getAppeal(me.householdId), getCase(me.householdId)]);
  if (!row) return <NoCaseYet requested={appeal.caseRequestedAt} />;
  const items = proofChecklist(row.data, appeal.files, appeal.proofStatus);
  const listed = new Set(items.map((i) => i.key));
  const others = appeal.files.filter((f) => !listed.has(f.docType));
  const settled = (i: ProofItem) => i.state === "have" || i.state === "not_needed";
  const required = items.filter((i) => i.required);
  const optional = items.filter((i) => !i.required);
  const first = items.find((i) => i.slow && i.state === "missing");
  const groups = [
    { title: "Required", note: "A claim in your case doesn't stand without these. A packet isn't ready until each is in or marked as not applying.", items: required },
    { title: "Optional", note: "These strengthen a claim or answer a question an office may ask. Add what you have; don't hold the packet for them.", items: optional },
  ].filter((g) => g.items.length);

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-display text-2xl font-bold tabular-nums">
            {required.filter(settled).length} of {required.length} required documents settled
          </p>
          <p className="mt-1 max-w-xl text-sm text-muted">
            {first
              ? `Ask for the ${first.label.toLowerCase()} first. It takes the longest, and the case rests on it.`
              : "Each item proves a claim in your case. An aid office wants the conclusion on one page, not the whole file."}
            {optional.length > 0 && ` ${optional.filter(settled).length} of ${optional.length} optional ones are in.`}
          </p>
        </div>
      </Card>

      {groups.map((g) => (
        <section key={g.title}>
          <SectionTitle count={g.items.length}>{g.title}</SectionTitle>
          <p className="mb-3 max-w-2xl text-sm text-muted">{g.note}</p>
          <div className="space-y-4">
            {g.items.map((item) => {
              const s = STATE[item.state];
              return (
                <Card key={item.key} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{item.label}</p>
                      {item.slow && item.state === "missing" && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">Ask first</span>}
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>
                  </div>
                  <p className="text-sm text-muted">{item.says}</p>
                  {item.mustSay.length > 0 && (
                    <div className="rounded-xl bg-paper p-3 text-sm">
                      <Kicker>Yours has to show</Kicker>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {item.mustSay.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-xs text-muted">Proves: {item.claims.join(" · ")}</p>
                  {item.files.length > 0 && (
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {item.files.map((f) => (
                        <li key={f.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                          <a href={`${BASE}/files/${f.id}`} className="min-w-0 truncate font-medium hover:text-brand" title={f.filename}>
                            {f.filename}
                          </a>
                          <form action={removeAppealFile}>
                            <input type="hidden" name="id" value={f.id} />
                            <button type="submit" className="text-xs text-muted hover:text-danger">
                              Remove
                            </button>
                          </form>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-3">
                    <UploadForm docType={item.key} label="Add file" />
                    {item.state !== "have" && (
                      <div className="flex flex-wrap gap-2">
                        {item.state !== "requested" && <Mark k={item.key} mark="requested">I&apos;ve asked for it</Mark>}
                        {item.state !== "not_needed" && <Mark k={item.key} mark="not_needed">Doesn&apos;t apply</Mark>}
                        {item.state !== "missing" && <Mark k={item.key} mark="clear">Clear</Mark>}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}

      {others.length > 0 && (
        <Card className="space-y-3">
          <div>
            <Kicker>Also in the packet</Kicker>
            <p className="mt-1 text-sm text-muted">These don&apos;t prove a claim in the case. They stay with your story and are read, but may not need to go out.</p>
          </div>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {others.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <a href={`${BASE}/files/${f.id}`} className="block truncate font-medium hover:text-brand">
                    {f.filename}
                  </a>
                  <span className="text-xs text-muted">{proofDef(f.docType)?.label ?? "Other"}</span>
                </span>
                <form action={removeAppealFile}>
                  <input type="hidden" name="id" value={f.id} />
                  <button type="submit" className="text-xs text-muted hover:text-danger">
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <NextStep href={`${BASE}/schools`}>Next: put the packets together →</NextStep>
    </div>
  );
}
