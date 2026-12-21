import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

// A JSON answer checked against a zod schema, without the API's structured-output grammar. The
// grammar has a size limit, and a schema with many action types and nullable fields goes over it
// ("The compiled grammar is too large"): that stopped every intake reading on 2026-12-18. Here the
// schema is given to the model as text, the answer is validated, and one wrong answer is sent
// back with what was wrong. Callers still check every value before acting on it.

export type JsonReply<T> = { value: T; model: string; inputTokens: number; outputTokens: number };

export async function jsonReply<T>(
  schema: z.ZodType<T>,
  req: { model: string; maxTokens: number; effort: "low" | "medium" | "high"; system: string; content: Anthropic.MessageParam["content"] },
): Promise<JsonReply<T>> {
  const client = new Anthropic();
  const system = `${req.system}\n\nAnswer with one JSON object and nothing else: no words before or after it, no code fence. Every field in the schema must be present; use null only where the schema allows it. It must match this JSON Schema:\n${JSON.stringify(z.toJSONSchema(schema))}`;
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: req.content }];
  let inputTokens = 0;
  let outputTokens = 0;
  let problem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client.messages.create({ model: req.model, max_tokens: req.maxTokens, output_config: { effort: req.effort }, system, messages });
    inputTokens += res.usage.input_tokens;
    outputTokens += res.usage.output_tokens;
    if (res.stop_reason === "refusal") throw new Error("the model declined to read it");
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    try {
      const parsed = schema.safeParse(JSON.parse(text.slice(start, end + 1)));
      if (parsed.success) return { value: parsed.data, model: res.model, inputTokens, outputTokens };
      problem = parsed.error.issues
        .slice(0, 12)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
    } catch {
      problem = res.stop_reason === "max_tokens" ? "the answer was cut off before the JSON ended" : "the answer was not valid JSON";
    }
    messages.push({ role: "assistant", content: text || "(nothing)" }, { role: "user", content: `That didn't match the schema (${problem}). Send the corrected JSON object only.` });
  }
  throw new Error(`the answer didn't fit the expected shape (${problem.slice(0, 200)})`);
}
