import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { requireAgreed } from "@/lib/agreements";
import { asColorMode, asTheme } from "@/lib/appearance";
import { Wordmark } from "@/components/ui";
import { WelcomeForm } from "./welcome-form";

export const metadata = { title: "Welcome · Keep Your Kidneys" };

// First sign-in (no name yet): theme, light or dark, name, then the walkthrough now or later.
export default async function WelcomePage() {
  const user = await requireUser();
  await requireAgreed(user);
  const db = await getDb();
  const household = await db.query.households.findFirst({ where: eq(schema.households.id, user.householdId) });

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-3xl text-center">
        <Wordmark className="text-2xl" />
        <div className="mt-10">
          <WelcomeForm
            isParent={user.role === "parent"}
            householdName={household?.name ?? ""}
            intro={
              user.role === "parent"
                ? "Welcome. Let's set up your family's workspace, starting with how it looks to you."
                : "Welcome. Your family set up a space to choose your college together. First, how should it look?"
            }
            initialTheme={asTheme(user.theme)}
            initialMode={asColorMode(user.colorMode)}
          />
        </div>
      </div>
    </main>
  );
}
