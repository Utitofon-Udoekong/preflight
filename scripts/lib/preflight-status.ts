import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { EvaluationResult, PendingTx } from "./evaluate.js";

export interface TerminalLine {
  time: string;
  message: string;
}

export interface PreflightEvaluation {
  txId: string;
  description: string;
  verdict: string;
  triggeredRules: string[];
  txHash: string;
  reasoningHash?: string;
  timestamp: string;
  onChainTxHash?: string;
}

export interface PreflightStatus {
  hasRun: boolean;
  updatedAt: string;
  evaluatedIds: string[];
  evaluations: PreflightEvaluation[];
  terminal: TerminalLine[];
  baseline?: {
    source: string;
    historyCount: number;
    medianTransferUsd: number;
    monthlySpendUsd: number;
    transfersLast24h: number;
    computedAt: string;
  };
}

const STATUS_FILE = "preflight_status.json";

export function readPreflightStatus(root = process.cwd()): PreflightStatus {
  const path = join(root, STATUS_FILE);
  if (!existsSync(path)) {
    return { hasRun: false, updatedAt: "", evaluatedIds: [], evaluations: [], terminal: [] };
  }
  return JSON.parse(readFileSync(path, "utf-8")) as PreflightStatus;
}

export function writePreflightStatus(status: PreflightStatus, root = process.cwd()): void {
  writeFileSync(join(root, STATUS_FILE), JSON.stringify(status, null, 2), "utf-8");
}

export function appendTerminal(lines: TerminalLine[], message: string): TerminalLine[] {
  lines.push({ time: new Date().toISOString().slice(11, 19), message });
  return lines;
}

export function evaluationToStatusEntry(
  tx: PendingTx,
  result: EvaluationResult,
  onChainTxHash?: string
): PreflightEvaluation {
  return {
    txId: tx.id,
    description: tx.description,
    verdict: result.verdict,
    triggeredRules: result.triggeredRules,
    txHash: result.txHash,
    reasoningHash: result.reasoningHash,
    timestamp: new Date().toISOString(),
    onChainTxHash,
  };
}
