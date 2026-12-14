"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavLink = { href: string; label: string; locked?: boolean };

export function NavLinks({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  return (
    <nav className="-mx-2 flex min-w-0 max-w-full items-center gap-1 overflow-x-auto px-2 text-sm [scrollbar-width:none] max-sm:order-last max-sm:w-full">
      {links.map((l) => {
        const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition ${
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
