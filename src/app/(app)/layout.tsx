import { and, count, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { requireAgreed } from "@/lib/agreements";
import { OUTLOOK_OPEN_TO_STUDENTS } from "@/lib/outlook-access";
import { devLoginEnabled } from "@/lib/dev";
import { Wordmark } from "@/components/ui";
import { signOut } from "../auth/verify/actions";
import { AccountMenu } from "./account-menu";
import { NavLinks } from "./nav-links";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  // The welcome comes first (it asks for the agreement itself), then the agreement for anyone the
  // Terms or Privacy Policy changed on since.
  if (!user.welcomedAt || !user.name) redirect("/welcome");
  await requireAgreed(user);

  const db = await getDb();
  const [household, [attention]] = await Promise.all([
    db.query.households.findFirst({ where: eq(schema.households.id, user.householdId) }),
    // Inbox now lives in the account menu, so flag the items that need a person.
    db
      .select({ n: count() })
      .from(schema.intakeItems)
      .where(and(eq(schema.intakeItems.householdId, user.householdId), inArray(schema.intakeItems.status, ["held", "failed"]))),
  ]);
  const isParent = user.role === "parent";

  const links = [
    { href: "/", label: "Home" },
    { href: "/schools", label: "Schools" },
    { href: "/scholarships", label: "Scholarships" },
    { href: "/plan", label: "Game plan" },
    { href: "/timeline", label: "Timeline" },
    ...(isParent || OUTLOOK_OPEN_TO_STUDENTS ? [{ href: "/outlook", label: "Outlook", locked: !OUTLOOK_OPEN_TO_STUDENTS }] : []),
    { href: "/payback", label: "Payback" },
    ...(isParent ? [{ href: "/aid", label: "Financial aid", locked: true }, { href: "/finances", label: "Finances", locked: true }] : []),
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
          <div className="ml-auto flex items-center">
            <AccountMenu name={user.name} role={user.role} household={household?.name ?? ""} inboxAttention={attention?.n ?? 0} signOut={signOut} />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-8 text-xs text-muted sm:px-6">
        <span>Keep Your Kidneys · close the gap, keep both</span>
        <span className="flex gap-4">
          <Link href="/workflow" className="hover:text-ink">
            Workflow
          </Link>
          <Link href="/terms" className="hover:text-ink">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <Link href="/brand" className="hover:text-ink">
            Brand guide
          </Link>
        </span>
      </footer>
    </div>
  );
}
