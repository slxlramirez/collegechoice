import { eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { devLoginEnabled } from "@/lib/dev";
import { Wordmark } from "@/components/ui";
import { signOut } from "../auth/verify/actions";
import { NavLinks } from "./nav-links";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  if (!user.name) redirect("/welcome");

  const db = await getDb();
  const household = await db.query.households.findFirst({ where: eq(schema.households.id, user.householdId) });
  const isParent = user.role === "parent";

  const links = [
    { href: "/", label: "Home" },
    { href: "/schools", label: "Schools" },
    { href: "/scholarships", label: "Scholarships" },
    { href: "/plan", label: "Game plan" },
    { href: "/inbox", label: "Inbox" },
    { href: "/profile", label: "Profile" },
    { href: "/household", label: "Family" },
    ...(isParent
      ? [
          { href: "/outlook", label: "Outlook", locked: true },
          { href: "/finances", label: "Finances", locked: true },
        ]
      : []),
  ];

  return (
    <div className="flex flex-1 flex-col">
      {devLoginEnabled() && (
        <div className="bg-accent-soft px-4 py-1.5 text-center text-xs text-accent">
          Local dev · signed in as <strong>{user.name}</strong> ({user.role}) ·{" "}
          <Link href="/dev" className="font-semibold underline">
            switch user
          </Link>
        </div>
      )}
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/" className="shrink-0">
            <Wordmark />
          </Link>
          <NavLinks links={links} />
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-muted sm:inline">
              {household?.name} · <span className="text-ink">{user.name}</span>
            </span>
            <form action={signOut}>
              <button className="text-muted hover:text-ink" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 pb-8 text-xs text-muted sm:px-6">
        <span>College Choice · close the gap, together</span>
        <Link href="/brand" className="hover:text-ink">
          Brand guide
        </Link>
      </footer>
    </div>
  );
}
