import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import { keccak256, toBytes, type Hex } from "viem";

export interface ReasoningPayload {
  txId: string;
  verdict: string;
  triggeredRules: string[];
  description: string;
  amountUsd: number;
  recipient: string;
  baseline?: Record<string, unknown>;
  llmExplanation?: string;
  llmModel?: string;
  evaluatedAt: string;
}

export function reasoningPayloadHash(payload: ReasoningPayload): Hex {
  return keccak256(toBytes(JSON.stringify(payload)));
}

export function writeReasoning(
  payload: ReasoningPayload,
  root = process.cwd()
): Hex {
  const dir = join(root, "reasoning");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const hash = reasoningPayloadHash(payload);
  writeFileSync(join(dir, `${hash}.json`), JSON.stringify(payload, null, 2));
  return hash;
}

export function readReasoningByHash(hash: string, root = process.cwd()): ReasoningPayload | null {
  const path = join(root, "reasoning", `${hash}.json`);
  if (!existsSync(path)) {
    const dir = join(root, "reasoning");
    if (!existsSync(dir)) return null;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".json") || file === "baseline.json") continue;
      const content = JSON.parse(readFileSync(join(dir, file), "utf-8")) as ReasoningPayload;
      if (reasoningPayloadHash(content) === hash) return content;
    }
    return null;
  }
  return JSON.parse(readFileSync(path, "utf-8")) as ReasoningPayload;
}
