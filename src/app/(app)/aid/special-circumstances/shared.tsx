import Link from "next/link";
import type { ReactNode } from "react";

// Small pieces the steps share.

const TZ = "America/Chicago";
export const when = (d: Date) => d.toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const fileSize = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const usd = (n: number | undefined) => (n == null ? "" : `$${Math.round(n).toLocaleString("en-US")}`);
export const BASE = "/aid/special-circumstances";

export function Kicker({ children, className = "text-muted" }: { children: ReactNode; className?: string }) {
  return <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${className}`}>{children}</p>;
}

export function Dots({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2.5">
          <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-muted" />
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

/** Shown on steps 2 to 5 before there is a case to work from. */
export function NoCaseYet({ requested }: { requested: Date | null }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
      <p className="font-display text-xl font-bold">{requested ? "This step opens when your case is ready" : "This step needs your case"}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        {requested
          ? `Nothing to do here yet. You asked for your case ${when(requested)}, and we'll email you when it's ready.`
          : "Tell your story first, then build your case. Everything here is drawn from it."}
      </p>
      {!requested && (
        <Link href={`${BASE}/tell`} className="mt-4 inline-block text-sm font-semibold text-brand hover:underline">
          Go to Tell it →
        </Link>
      )}
    </div>
  );
}

/** The link to the next step, at the bottom of each page. */
export function NextStep({ href, children }: { href: string; children: ReactNode }) {
  return (
    <div className="flex justify-end">
      <Link href={href} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink hover:opacity-90">
        {children}
      </Link>
    </div>
  );
}
