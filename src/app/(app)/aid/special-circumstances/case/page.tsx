import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { getCase, caseProgress } from "@/lib/appeal-case";
import { caseAutoEnabled } from "@/lib/appeal-case-ai";
import { LEAVE_OUT, claimDef, requestDef, type FormFit } from "@/lib/aid-catalog";
import { VERDICT_LABEL, type Strength, type Verdict } from "@/lib/appeal-case-schema";
import { Card } from "@/components/ui";
import { SectionTitle } from "@/components/brand";
import { BASE, Dots, Kicker, NextStep, NoCaseYet } from "../shared";
import { StaleBanner } from "../stale-banner";

const VERDICT_CLS: Record<Verdict, string> = {
  lead: "bg-good-soft text-good",
  keep: "bg-brand-soft text-ink",
  reword: "bg-accent-soft text-accent",
  cut: "bg-paper text-muted border border-line",
};
const STRENGTH: Record<Strength, { label: string; cls: string }> = {
  strong: { label: "Well supported", cls: "bg-good-soft text-good" },
  moderate: { label: "Needs more proof", cls: "bg-accent-soft text-accent" },
  weak: { label: "Thin so far", cls: "bg-paper text-muted border border-line" },
};
const FIT: Record<FormFit, { label: string; cls: string }> = {
  yes: { label: "Yes", cls: "text-good" },
  rarely: { label: "Rarely", cls: "text-accent" },
  no: { label: "Not counted", cls: "text-muted" },
};

// Step 3: the argument. What the packet says, what was worth saying, the claims and what each one asks for.
export default async function CasePage() {
  const me = await requireParent();
  const [appeal, row, progress] = await Promise.all([getAppeal(me.householdId), getCase(me.householdId), caseProgress(me.householdId)]);
  if (!row) return <NoCaseYet requested={appeal.caseRequestedAt} />;
  const c = row.data;
  const claimById = new Map(c.claims.map((x) => [x.id, x]));

  return (
    <div className="space-y-8">
      {progress.stale && <StaleBanner changes={progress.changes} builtAt={row.createdAt} requested={appeal.caseRequestedAt} auto={caseAutoEnabled()} />}

      <section className="space-y-4">
        <Card className="space-y-3 border-brand/40">
          <Kicker className="text-accent">The argument</Kicker>
          <p className="font-display text-2xl font-bold leading-snug tracking-tight">{c.argument}</p>
          <p className="text-sm text-muted">
            <span className="font-medium text-ink">Without it, the forms read: </span>
            {c.formsRead}
          </p>
        </Card>
        <p className="max-w-2xl text-sm text-muted">
          Aid offices adjust numbers when a documented circumstance explains them. They don&apos;t adjust for risk. So every claim below
          lands on a request with a figure, and every claim has its proof.
        </p>
      </section>

      <section>
        <SectionTitle count={c.claims.length}>Claims</SectionTitle>
        <div className="grid gap-4 lg:grid-cols-2">
          {c.claims.map((x) => {
            const s = STRENGTH[x.strength];
            const asks = c.requests.filter((r) => r.claimIds.includes(x.id));
            return (
              <Card key={x.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <Kicker>{claimDef(x.kind)?.label ?? "Claim"}</Kicker>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>
                </div>
                <p className="font-semibold leading-snug">{x.statement}</p>
                <p className="text-sm text-muted">
                  {asks.length ? `Supports: ${asks.map((r) => requestDef(r.key)?.label ?? r.key).join("; ")}.` : "Context for the letter. It supports no request on its own."}
                </p>
                <p className="text-sm text-muted">
                  Proof: {x.proofs.length} document{x.proofs.length === 1 ? "" : "s"} on the checklist{(() => {
                    const req = x.proofs.filter((pr) => (pr as { need?: string }).need === "required").length;
                    return req ? `, ${req} required` : "";
                  })()}.
                </p>
              </Card>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle count={c.requests.length}>What to ask for</SectionTitle>
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Request</th>
                <th className="px-4 py-2.5 font-medium">The figure</th>
                <th className="px-4 py-2.5 font-medium">FAFSA-only schools</th>
                <th className="px-4 py-2.5 font-medium">CSS Profile schools</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line align-top">
              {c.requests.map((r) => {
                const def = requestDef(r.key);
                return (
                  <tr key={r.key}>
                    <td className="max-w-sm px-4 py-3">
                      <p className="font-semibold">{def?.label ?? r.key}</p>
                      <p className="mt-1 text-muted">{r.basis}</p>
                      <p className="mt-1 text-xs text-muted">
                        Rests on: {r.claimIds.map((id) => claimDef(claimById.get(id)?.kind ?? "")?.label ?? id).join("; ")}
                      </p>
                    </td>
                    <td className="max-w-xs px-4 py-3">{r.figure}</td>
                    <td className={`px-4 py-3 font-medium ${FIT[def?.fafsa ?? "no"].cls}`}>{FIT[def?.fafsa ?? "no"].label}</td>
                    <td className={`px-4 py-3 font-medium ${FIT[def?.css ?? "no"].cls}`}>{FIT[def?.css ?? "no"].label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        <p className="mt-2 text-xs text-muted">The FAFSA doesn&apos;t count the family home and rarely moves on savings. Schools that use the CSS Profile count both.</p>
      </section>

      <section>
        <SectionTitle>What to say and what to leave out</SectionTitle>
        <Card padded={false} className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <tbody className="divide-y divide-line align-top">
              {c.points.map((p, i) => (
                <tr key={i}>
                  <td className="w-1/3 px-4 py-3 font-medium">{p.point}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${VERDICT_CLS[p.verdict]}`}>{VERDICT_LABEL[p.verdict]}</span>
                  </td>
                  <td className="px-4 py-3 text-muted">{p.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <Card className="space-y-3">
        <Kicker>Don&apos;t send</Kicker>
        <Dots items={[...c.leaveOut, ...LEAVE_OUT]} />
      </Card>

      <p className="text-xs text-muted">This is guidance, not a promise: each school decides. Send only what is true as written.</p>
      <NextStep href={`${BASE}/letter`}>Next: the letter →</NextStep>
    </div>
  );
}
