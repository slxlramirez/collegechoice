import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL, legalReady } from "@/lib/legal";

/** The operator, contact and state as written in the documents (a visible blank until filled in). */
export const who = {
  operator: () => LEGAL.operator || "[operator name]",
  email: () => LEGAL.contactEmail || "[contact email]",
  /** "Logan Ramirez, logan@…" */
  contact: () => (LEGAL.contactEmail ? `${LEGAL.contactName ? `${LEGAL.contactName}, ` : ""}${LEGAL.contactEmail}` : "[contact email]"),
  state: () => LEGAL.governingState || "[state]",
};

export function LegalPage({ title, version, children }: { title: string; version: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/" className="text-sm font-semibold text-brand">
        ← {LEGAL.appName}
      </Link>
      {!legalReady() && (
        <p className="mt-4 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
          <strong>Draft, not yet in effect.</strong> The operator&apos;s name, contact email and governing state still need to be filled in.
        </p>
      )}
      <h1 className="mt-4 font-display text-4xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted">
        Version {version} · effective {LEGAL.effective} · <Link href="/terms" className="underline">Terms of Use</Link> ·{" "}
        <Link href="/privacy" className="underline">Privacy Policy</Link>
      </p>
      <div className="legal mt-8 space-y-6 text-[15px] leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-6">
        {children}
      </div>
    </main>
  );
}
