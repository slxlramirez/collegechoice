import Link from "next/link";
import { Button, Card, Wordmark } from "@/components/ui";
import { completeSignIn } from "./actions";

export const metadata = { title: "Sign in · College Choice" };

// The emailed link lands here and the user clicks once more to finish.
// The token is only spent on that POST, so email scanners that pre-open
// links can't burn it.
export default async function VerifyPage({ searchParams }: PageProps<"/auth/verify">) {
  const { token } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm text-center">
        <Wordmark className="text-3xl" />
        <Card className="mt-8">
          {typeof token === "string" && token ? (
            <form action={completeSignIn} className="space-y-4">
              <input type="hidden" name="token" value={token} />
              <p className="text-muted">You&apos;re one click away.</p>
              <Button type="submit" className="w-full">
                Continue to College Choice
              </Button>
            </form>
          ) : (
            <p className="text-muted">
              This sign-in link is incomplete.{" "}
              <Link href="/login" className="text-brand underline">
                Request a new one
              </Link>
              .
            </p>
          )}
        </Card>
      </div>
    </main>
  );
}
