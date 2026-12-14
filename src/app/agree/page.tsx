import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { hasAgreed } from "@/lib/agreements";
import { LEGAL, agreementStatement } from "@/lib/legal";
import { Wordmark } from "@/components/ui";
import { signOut } from "../auth/verify/actions";
import { AgreeForm } from "./agree-form";

export const metadata = { title: `Before you start · ${LEGAL.appName}` };

/** Shown at first sign-in, and again whenever the Terms or Privacy Policy change. */
export default async function AgreePage() {
  const user = await requireUser();
  if (await hasAgreed(user)) redirect("/");
  const isParent = user.role === "parent";
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl space-y-6">
        <Wordmark className="text-2xl" />
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Before you start</h1>
          <p className="mt-2 text-muted">
            Please read the <Link href="/terms" target="_blank" className="text-brand underline">Terms of Use</Link> and the{" "}
            <Link href="/privacy" target="_blank" className="text-brand underline">Privacy Policy</Link>. In short:
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
            <li>
              <strong className="text-ink">Estimates, not advice.</strong> The app&apos;s numbers and AI ideas are educational estimates, not
              financial, legal or tax advice. Check with the school&apos;s aid office before borrowing or deciding.
            </li>
            <li>
              <strong className="text-ink">Your information stays your family&apos;s.</strong> It&apos;s used only to run the app, never sold.
              Hosting, email and some AI features (from Anthropic) handle it for us, as the Privacy Policy lists.
            </li>
            <li>
              <strong className="text-ink">Students under 18</strong> use the app with a parent or guardian, who agrees for them.
            </li>
          </ul>
        </div>
        <AgreeForm statement={agreementStatement(isParent ? "parent" : "student")} />
        <form action={signOut} className="text-xs text-muted">
          We record the date, the versions you agreed to, your IP address and your browser, as proof of this agreement. Don&apos;t agree?{" "}
          <button type="submit" className="underline">
            Sign out
          </button>
          .
        </form>
      </div>
    </main>
  );
}
