import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { Button, Card, Wordmark } from "@/components/ui";
import { signOutToStart } from "./actions";
import { StartForm } from "./start-form";

export const metadata = { title: "Start · Keep Your Kidneys" };

// A new family with an invite code starts here: /start?code=BEAN-7K4P (src/lib/access-codes.ts).
export default async function StartPage({ searchParams }: PageProps<"/start">) {
  const me = await getCurrentUser();
  const { code, error } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Wordmark className="text-3xl" />
          <p className="mt-3 font-display font-soft text-lg text-muted">College, paid for. Kidneys, intact.</p>
        </div>
        <Card>
          <h1 className="font-display font-soft text-2xl font-bold tracking-tight">Start your family&apos;s workspace</h1>
          <p className="mb-5 mt-1 text-sm text-muted">Somebody sent you a code. Good news: that&apos;s the hard part.</p>
          {error === "code" && (
            <p className="mb-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">
              That code was used up or expired before your link was opened. Ask for a new one.
            </p>
          )}
          {me ? (
            <div className="space-y-3 text-sm">
              <p>
                You&apos;re signed in as <strong>{me.name || me.email}</strong>. To start a different family, sign out first.
              </p>
              <div className="flex flex-wrap gap-3">
                <form action={signOutToStart}>
                  <input type="hidden" name="code" value={typeof code === "string" ? code : ""} />
                  <Button type="submit">Sign out and start</Button>
                </form>
                <Link href="/" className="rounded-lg border border-line px-4 py-2.5 font-semibold">
                  Back to my family
                </Link>
              </div>
            </div>
          ) : (
            <StartForm code={typeof code === "string" ? code : ""} />
          )}
        </Card>
        <p className="mt-6 text-center text-sm text-muted">
          Already in?{" "}
          <Link href="/login" className="font-medium text-brand underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
