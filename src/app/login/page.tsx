import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { devLoginEnabled } from "@/lib/dev";
import { Card, Wordmark } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · College Choice" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Wordmark className="text-3xl" />
          <p className="mt-2 text-muted">Choosing a college, together.</p>
        </div>
        <Card>
          {error === "expired" && (
            <p className="mb-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">
              That link has expired or was already used. Request a new one below.
            </p>
          )}
          <LoginForm />
        </Card>
        <p className="mt-6 text-center text-xs text-muted">Private family workspace. Access is by invitation.</p>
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
