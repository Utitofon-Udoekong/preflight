import { readFileSync } from "fs";
import { join } from "path";
import { keccak256, toBytes, type Hex } from "viem";
import { fetchPendingSafeTxs, fetchPendingSafeTxsFromApi } from "./safe.js";
import type { TreasuryBaseline } from "./treasury-baseline.js";

export type VerdictLabel = "APPROVE" | "DENY" | "FLAG";

export interface PendingTx {
  id: string;
  safeAddress: string;
  to: string;
  value: string;
  data: string;
  token?: string;
  amountRaw?: string;
  decimals?: number;
  amountUsd: number;
  recipient?: string;
  description: string;
  nonce?: number;
  submissionDate?: string;
}

export interface PreflightRules {
  version: number;
  maxSingleTransferUsd: number;
  monthlySpendCapUsd: number;
  velocityMaxTransfersPer24h: number;
  velocityMaxUsdPer24h: number;
  anomalyMultiplier: number;
  allowedRecipients: string[];
  allowedContracts: string[];
  rules: { id: number; name: string; description: string }[];
}

export interface EvaluateContext {
  baseline: TreasuryBaseline;
  allPending?: PendingTx[];
  priorInCycle?: PendingTx[];
}

export interface EvaluationResult {
  verdict: VerdictLabel;
  ruleFlags: number;
  triggeredRules: string[];
  reasoning: Record<string, unknown>;
  txHash: Hex;
  reasoningHash: Hex;
}

export const RULE_BIT: Record<string, number> = {
  MAX_TRANSFER: 1 << 0,
  RECIPIENT_WHITELIST: 1 << 1,
  CONTRACT_WHITELIST: 1 << 2,
  NONZERO_VALUE: 1 << 3,
  VELOCITY_SPIKE: 1 << 4,
  MONTHLY_CAP: 1 << 5,
  ANOMALY_AMOUNT: 1 << 6,
};

const DENY_BITS =
  RULE_BIT.MAX_TRANSFER |
  RULE_BIT.RECIPIENT_WHITELIST |
  RULE_BIT.MONTHLY_CAP;

export function loadPreflightRules(root = process.cwd()): PreflightRules {
  const raw = readFileSync(join(root, "preflight", "rules.json"), "utf-8");
  return JSON.parse(raw) as PreflightRules;
}

function loadFixtureTxs(root = process.cwd()): PendingTx[] {
  const raw = readFileSync(join(root, "test", "fixtures", "pending_txs.json"), "utf-8");
  return JSON.parse(raw) as PendingTx[];
}

export async function loadPendingTxs(root = process.cwd()): Promise<PendingTx[]> {
  if (process.env.USE_FIXTURES === "true") {
    return loadFixtureTxs(root);
  }

  const safeAddress = process.env.SAFE_ADDRESS;
  if (!safeAddress) {
    throw new Error(
      "SAFE_ADDRESS is required when USE_FIXTURES is not true. See docs/SAFE_SETUP.md"
    );
  }

  try {
    return await fetchPendingSafeTxs(safeAddress);
  } catch {
    return fetchPendingSafeTxsFromApi(safeAddress);
  }
}

function norm(addr: string) {
  return addr.toLowerCase();
}

function velocityForRecipient(
  tx: PendingTx,
  recipient: string,
  ctx: EvaluateContext
): { count: number; sumUsd: number } {
  const key = norm(recipient);
  const baseline = ctx.baseline.recipient24h[key] ?? { count: 0, sumUsd: 0 };
  let count = baseline.count;
  let sumUsd = baseline.sumUsd;
  const txNonce = tx.nonce ?? 0;

  if (ctx.allPending?.length) {
    for (const p of ctx.allPending) {
      if (norm(p.recipient ?? p.to) !== key) continue;
      if ((p.nonce ?? 0) <= txNonce) {
        count += 1;
        sumUsd += p.amountUsd;
      }
    }
  } else {
    for (const p of ctx.priorInCycle ?? []) {
      if (norm(p.recipient ?? p.to) === key) {
        count += 1;
        sumUsd += p.amountUsd;
      }
    }
    count += 1;
    sumUsd += tx.amountUsd;
  }

  return { count, sumUsd };
}

export function evaluateTx(
  tx: PendingTx,
  rules: PreflightRules,
  ctx: EvaluateContext
): EvaluationResult {
  let ruleFlags = 0;
  const triggeredRules: string[] = [];
  const recipient = tx.recipient ?? tx.to;
  const baseline = ctx.baseline;

  if (tx.amountUsd > rules.maxSingleTransferUsd) {
    ruleFlags |= RULE_BIT.MAX_TRANSFER;
    triggeredRules.push("MAX_TRANSFER");
  }

  const recipientOk = rules.allowedRecipients.some((a) => norm(a) === norm(recipient));
  const contractOk = rules.allowedContracts.some((a) => norm(a) === norm(tx.to));

  if (!recipientOk && !contractOk) {
    ruleFlags |= RULE_BIT.RECIPIENT_WHITELIST;
    triggeredRules.push("RECIPIENT_WHITELIST");
  }

  if (tx.data && tx.data !== "0x" && !contractOk && !recipientOk) {
    ruleFlags |= RULE_BIT.CONTRACT_WHITELIST;
    if (!triggeredRules.includes("RECIPIENT_WHITELIST")) {
      triggeredRules.push("CONTRACT_WHITELIST");
    }
  }

  const hasValue = tx.value !== "0" && tx.value !== "0x0";
  const hasData = tx.data && tx.data !== "0x";
  if (!hasValue && !hasData && tx.amountUsd === 0) {
    ruleFlags |= RULE_BIT.NONZERO_VALUE;
    triggeredRules.push("NONZERO_VALUE");
  }

  const cycleSpend =
    (ctx.priorInCycle ?? []).reduce((s, p) => s + p.amountUsd, 0) + tx.amountUsd;
  if (baseline.monthlySpendUsd + cycleSpend > rules.monthlySpendCapUsd) {
    ruleFlags |= RULE_BIT.MONTHLY_CAP;
    triggeredRules.push("MONTHLY_CAP");
  }

  const { count: velocityCount, sumUsd: velocitySum } = velocityForRecipient(tx, recipient, ctx);
  if (
    velocityCount > rules.velocityMaxTransfersPer24h ||
    velocitySum > rules.velocityMaxUsdPer24h
  ) {
    ruleFlags |= RULE_BIT.VELOCITY_SPIKE;
    triggeredRules.push("VELOCITY_SPIKE");
  }

  if (
    baseline.medianTransferUsd > 0 &&
    tx.amountUsd > baseline.medianTransferUsd * rules.anomalyMultiplier
  ) {
    ruleFlags |= RULE_BIT.ANOMALY_AMOUNT;
    triggeredRules.push("ANOMALY_AMOUNT");
  }

  let verdict: VerdictLabel = "APPROVE";
  if (ruleFlags & DENY_BITS) {
    verdict = "DENY";
  } else if (ruleFlags !== 0) {
    verdict = "FLAG";
  }

  const reasoning = {
    txId: tx.id,
    description: tx.description,
    recipient,
    amountUsd: tx.amountUsd,
    to: tx.to,
    triggeredRules,
    verdict,
    velocityCount,
    velocitySumUsd: velocitySum,
    baselineMedian: baseline.medianTransferUsd,
    baselineMonthlySpend: baseline.monthlySpendUsd,
    evaluatedAt: new Date().toISOString(),
  };

  const txHash =
    tx.id.startsWith("0x") && tx.id.length === 66 ? (tx.id as Hex) : keccak256(toBytes(tx.id));
  const reasoningHash = keccak256(toBytes(JSON.stringify(reasoning)));

  return { verdict, ruleFlags, triggeredRules, reasoning, txHash, reasoningHash };
}

export function verdictToEnum(v: VerdictLabel): 0 | 1 | 2 {
  if (v === "DENY") return 1;
  if (v === "FLAG") return 2;
  return 0;
}
