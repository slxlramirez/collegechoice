import Link from "next/link";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PageHeader } from "@/components/brand";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { PlanTabs } from "../tabs";
import { when } from "./when";

export const metadata = { title: "Plan conversations · Keep Your Kidneys" };

export default async function ConversationsPage() {
  const user = await requireUser();
  const db = await getDb();
  const mine = eq(schema.planChats.householdId, user.householdId);
  const chats = await db
    .select({
      id: schema.planChats.id,
      userId: schema.planChats.userId,
      name: schema.users.name,
      at: schema.planChats.lastMessageAt,
      messages: count(schema.planMessages.id),
      changes: sql<number>`coalesce(sum(jsonb_array_length(${schema.planMessages.changes})), 0)::int`,
    })
    .from(schema.planChats)
    .innerJoin(schema.users, eq(schema.users.id, schema.planChats.userId))
    .leftJoin(schema.planMessages, eq(schema.planMessages.chatId, schema.planChats.id))
    .where(user.role === "parent" ? mine : and(mine, eq(schema.planChats.userId, user.id)))
    .groupBy(schema.planChats.id, schema.users.name)
    .orderBy(desc(schema.planChats.lastMessageAt))
    .limit(200);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Saved word for word"
        title="Conversations"
        lede={user.role === "parent" ? "Every conversation anyone in the family has had with the plan guide." : "Your conversations with the plan guide. Your parents can read these too."}
      />
      <PlanTabs active="conversations" />
      {chats.length === 0 ? (
        <Card className="text-center text-muted">
          None yet.{" "}
          <Link href="/plan/guide" className="font-medium text-brand hover:underline">
            Open the plan guide
          </Link>
        </Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {chats.map((c) => (
              <li key={c.id}>
                <Link href={`/plan/conversations/${c.id}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4 hover:text-brand">
                  <span className="font-semibold">
                    {c.userId === user.id ? "You" : c.name}
                    <span className="ml-2 font-normal text-muted">{when(c.at)}</span>
                  </span>
                  <span className="text-sm text-muted">
                    {c.messages} {c.messages === 1 ? "message" : "messages"} · {c.changes} {c.changes === 1 ? "change" : "changes"} to the plan
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
