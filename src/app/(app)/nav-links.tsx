"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavLink = { href: string; label: string; locked?: boolean };

export function NavLinks({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1 text-sm">
      {links.map((l) => {
        const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              active ? "bg-paper text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {l.label}
            {l.locked && (
              <span className="ml-1 text-xs text-accent" title="Parents only">
                ●
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
