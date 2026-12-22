import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/db";
import { PageHeader } from "@/components/brand";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { chatMessages, readableChat } from "@/lib/plan-chat";
import { splitChoices } from "@/lib/plan-chat-format";
import { ChatText, Saved } from "../../chat-text";
import { when } from "../when";

export const metadata = { title: "Conversation · Keep Your Kidneys" };

export default async function ConversationPage({ params }: PageProps<"/plan/conversations/[id]">) {
  const user = await requireUser();
  const chat = await readableChat(user, (await params).id);
  if (!chat) notFound();
  const db = await getDb();
  const [messages, who] = await Promise.all([chatMessages(chat.id), db.query.users.findFirst({ where: eq(schema.users.id, chat.userId) })]);
  const name = who?.name.split(" ")[0] || "Someone";
  const total = messages.reduce((n, m) => n + m.changes.length, 0);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/plan/conversations" className="text-sm font-medium text-brand hover:underline">
        ← Conversations
      </Link>
      <PageHeader title={chat.userId === user.id ? "You and the plan guide" : `${name} and the plan guide`} lede={`${when(chat.startedAt)} · ${total} ${total === 1 ? "change" : "changes"} to the plan`} />
      <Card className="space-y-6">
        {messages.map((m) => (
          <div key={m.id} className="space-y-2 [overflow-wrap:anywhere]">
            <p className="text-xs font-semibold text-muted">
              <span className={m.role === "user" ? "text-ink" : "text-accent"}>{m.role === "user" ? name : "Plan guide"}</span> · {when(m.createdAt)}
            </p>
            {m.role === "user" ? <p className="whitespace-pre-line">{m.text}</p> : <ChatText text={splitChoices(m.text).body} />}
            <Saved items={m.changes} />
          </div>
        ))}
      </Card>
    </div>
  );
}
