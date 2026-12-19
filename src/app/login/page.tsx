import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { devLoginEnabled } from "@/lib/dev";
import { Card, Wordmark } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · Keep Your Kidneys" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Wordmark className="text-3xl" />
          <p className="mt-3 font-display font-soft text-lg text-muted">College, paid for. Kidneys, intact.</p>
        </div>
        <Card>
          {error === "expired" && (
            <p className="mb-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">
              That link has expired or was already used. Request a new one below.
            </p>
          )}
          <LoginForm />
        </Card>
        <p className="mt-6 text-center text-sm text-muted">
          New here with an invite code?{" "}
          <Link href="/start" className="font-medium text-brand underline">
            Start here
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-muted">Private family workspace. Access is by invitation.</p>
        <p className="mt-2 text-center text-xs text-muted">
          <Link href="/terms" className="underline">
            Terms of Use
          </Link>{" "}
          ·{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>
        </p>
        {devLoginEnabled() && (
          <p className="mt-4 text-center text-sm">
            <Link href="/dev" className="font-semibold text-accent underline">
              Local dev: sign in without email →
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
