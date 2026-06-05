import { evaluateStrategy, type StrategyDecision } from "./rules.js";

export interface MarketInputs {
  eth_price: number;
  meth_price: number;
  usdy_price: number;
  sentiment: number;
  volatility: number;
  aum: number;
}

const SYSTEM_PROMPT = `You are Aegis, an autonomous Web3 portfolio manager on Mantle Network.
Output a single JSON object only (no markdown):
{
  "state": "BULLISH" | "NEUTRAL" | "BEARISH",
  "reasoning": "brief explanation",
  "target_meth_weight": integer 0-10000 (basis points, e.g. 5000 = 50%),
  "target_usdy_weight": integer 0-10000,
  "clmm_action": { "action": "ADD"|"REMOVE"|"HOLD", "tick_lower": int, "tick_upper": int, "amount_usd": number },
  "perp_action": { "action": "OPEN"|"CLOSE"|"HOLD", "size_usd": number, "leverage": number }
}
Constraints: weights must sum to 10000; max leverage 2.0; prefer delta-neutral hedging.`;

function llmDecisionToStrategy(raw: Record<string, unknown>, totalAum: number): StrategyDecision | null {
  const state = raw.state as string;
  if (!["BULLISH", "NEUTRAL", "BEARISH"].includes(state)) return null;

  const targetMETHWeight = Number(raw.target_meth_weight);
  const targetUSDYWeight = Number(raw.target_usdy_weight);
  if (
    !Number.isFinite(targetMETHWeight) ||
    !Number.isFinite(targetUSDYWeight) ||
    targetMETHWeight + targetUSDYWeight !== 10000
  ) {
    return null;
  }

  const clmm = raw.clmm_action as Record<string, unknown>;
  const perp = raw.perp_action as Record<string, unknown>;
  if (!clmm || !perp) return null;

  const leverage = Number(perp.leverage);
  if (!Number.isFinite(leverage) || leverage > 2) return null;

  const stateCode = state === "BULLISH" ? 1n : state === "BEARISH" ? 3n : 2n;

  return {
    state: state as StrategyDecision["state"],
    stateCode,
    reasoning: String(raw.reasoning || "LLM decision"),
    targetMETHWeight,
    targetUSDYWeight,
    clmmAction: {
      action: clmm.action as StrategyDecision["clmmAction"]["action"],
      tick_lower: Number(clmm.tick_lower) || 0,
      tick_upper: Number(clmm.tick_upper) || 0,
      amount_usd: Number(clmm.amount_usd) || 0,
    },
    perpAction: {
      action: perp.action as StrategyDecision["perpAction"]["action"],
      size_usd: Number(perp.size_usd) || 0,
      leverage: leverage || 0,
    },
  };
}

async function callOpenAICompatible(inputs: MarketInputs): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.LLM_API_KEY;
  const baseUrl = process.env.LLM_BASE_URL || "https://api.openai.com/v1";
  const model = process.env.LLM_MODEL || "gpt-4o-mini";

  if (!apiKey) return null;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Current Market State Inputs:\n${JSON.stringify(inputs, null, 2)}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    console.warn("LLM API error:", response.status, await response.text());
    return null;
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) return null;

  try {
    return JSON.parse(content) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function runReasoningCycle(inputs: MarketInputs): Promise<{
  decision: StrategyDecision;
  source: "llm" | "rules";
}> {
  const useLlm = process.env.USE_LLM !== "false";

  if (useLlm) {
    try {
      const raw = await callOpenAICompatible(inputs);
      if (raw) {
        const parsed = llmDecisionToStrategy(raw, inputs.aum);
        if (parsed) {
          return { decision: parsed, source: "llm" };
        }
        console.warn("LLM output failed guardrails; falling back to rules.");
      }
    } catch (e) {
      console.warn("LLM call failed; falling back to rules.", e);
    }
  }

  const decision = evaluateStrategy(inputs.volatility, inputs.sentiment, inputs.aum);
  return { decision, source: "rules" };
}
