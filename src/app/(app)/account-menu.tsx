"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Props = {
  name: string;
  role: string;
  household: string;
  /** Inbox items that need someone (held or couldn't be read). */
  inboxAttention: number;
  signOut: () => Promise<void>;
};

const ITEMS = [
  { href: "/profile", label: "Profile", hint: "" }, // hint depends on role, below
  { href: "/household", label: "Family", hint: "Who's in, invites" },
  { href: "/inbox", label: "Inbox", hint: "Emails read so far, and what they changed" },
];

/** Top-right avatar: who's signed in, plus Profile, Family, Inbox and Sign out. */
export function AccountMenu({ name, role, household, inboxAttention, signOut }: Props) {
  const pathname = usePathname();
  // Remember which page it was opened on, so navigating anywhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (o: boolean) => setOpenOn(o ? pathname : null);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const here = ITEMS.some((i) => pathname.startsWith(i.href));

  // Close on outside click and Esc.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpenOn(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenOn(null);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${name}${inboxAttention ? `, ${inboxAttention} inbox item${inboxAttention === 1 ? "" : "s"} need you` : ""}`}
        onClick={() => setOpen(!open)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition ${
          open || here ? "bg-brand text-brand-ink" : "bg-brand-soft text-brand hover:bg-brand hover:text-brand-ink"
        }`}
      >
        {initials || "?"}
        {inboxAttention > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-surface bg-danger" />}
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full z-40 mt-2 w-72 overflow-hidden rounded-2xl border border-line bg-surface shadow-lg">
          <div className="border-b border-line px-4 py-3">
            <p className="font-semibold">{name}</p>
            <p className="text-xs text-muted">
              {household} · {role === "parent" ? "Parent" : "Student"}
            </p>
          </div>
          <div className="p-1.5">
            {ITEMS.map((i) => {
              const active = pathname.startsWith(i.href);
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  role="menuitem"
                  className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 transition ${active ? "bg-paper" : "hover:bg-paper"}`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{i.label}</span>
                    <span className="block truncate text-xs text-muted">
                      {i.href === "/profile" ? (role === "parent" ? "Family questions, the 529, and the student's profile" : "About you, and the walkthrough") : i.hint}
                    </span>
                  </span>
                  {i.href === "/inbox" && inboxAttention > 0 && (
                    <span className="shrink-0 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger tabular-nums">{inboxAttention}</span>
                  )}
                </Link>
              );
            })}
          </div>
          <form action={signOut} className="border-t border-line p-1.5">
            <button type="submit" role="menuitem" className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-muted transition hover:bg-paper hover:text-ink">
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
