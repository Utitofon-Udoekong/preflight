import type { TreasuryBaseline } from "./treasury-baseline.js";
import type { PendingTx } from "./evaluate.js";

const DEFAULT_MODEL = "google/gemma-2-9b-it:free";

export function shouldSkipLlm(): boolean {
  return process.env.SKIP_LLM === "true" || !process.env.OPENROUTER_API_KEY;
}

function fallbackExplanation(
  tx: PendingTx,
  triggeredRules: string[],
  baseline: TreasuryBaseline
): string {
  return (
    `FLAG: ${tx.description}. Rules triggered: ${triggeredRules.join(", ") || "none"}. ` +
    `Treasury median transfer $${baseline.medianTransferUsd.toLocaleString()}, ` +
    `30d spend $${baseline.monthlySpendUsd.toLocaleString()}.`
  );
}

export async function explainFlag(
  tx: PendingTx,
  triggeredRules: string[],
  baseline: TreasuryBaseline
): Promise<{ explanation: string; model: string }> {
  if (shouldSkipLlm()) {
    return { explanation: fallbackExplanation(tx, triggeredRules, baseline), model: "fallback" };
  }

  const model = process.env.OPENROUTER_MODEL ?? DEFAULT_MODEL;
  const prompt = [
    "You are a DAO treasury CFO agent. Explain in 2 short sentences why this Safe transaction was FLAGged.",
    `Transaction: ${tx.description}`,
    `Amount USD: ${tx.amountUsd}`,
    `Recipient: ${tx.recipient ?? tx.to}`,
    `Triggered rules: ${triggeredRules.join(", ")}`,
    `Median transfer (30d history): $${baseline.medianTransferUsd}`,
    `Monthly spend (30d): $${baseline.monthlySpendUsd}`,
    `24h transfer count: ${baseline.transfersLast24h}`,
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://github.com/preflight-agent",
        "X-Title": "Preflight Treasury Agent",
      },
      body: JSON.stringify({
        model,
        max_tokens: 120,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { explanation: fallbackExplanation(tx, triggeredRules, baseline), model: "fallback" };
    }

    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = body.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return { explanation: fallbackExplanation(tx, triggeredRules, baseline), model: "fallback" };
    }
    return { explanation: text, model };
  } catch {
    return { explanation: fallbackExplanation(tx, triggeredRules, baseline), model: "fallback" };
  } finally {
    clearTimeout(timeout);
  }
}
