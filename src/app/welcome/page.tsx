import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { Card, Wordmark } from "@/components/ui";
import { WelcomeForm } from "./welcome-form";

export const metadata = { title: "Welcome · Keep Your Kidneys" };

export default async function WelcomePage() {
  const user = await requireUser();
  const db = await getDb();
  const household = await db.query.households.findFirst({ where: eq(schema.households.id, user.householdId) });

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm text-center">
        <Wordmark className="text-3xl" />
        <h1 className="mt-6 font-display text-2xl">Welcome</h1>
        <p className="mt-1 text-muted">
          {user.role === "parent"
            ? "Let's set up your family's workspace."
            : "Your family set up a space to choose your college together."}
        </p>
        <Card className="mt-6">
          <WelcomeForm isParent={user.role === "parent"} householdName={household?.name ?? ""} />
        </Card>
      </div>
    </main>
  );
}
