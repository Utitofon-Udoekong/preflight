import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import type { HistoricalTransfer } from "./safe-history.js";
import { fetchExecutedSafeTxs } from "./safe-history.js";

export interface Recipient24hStats {
  count: number;
  sumUsd: number;
}

export interface TreasuryBaseline {
  source: "live" | "demo";
  historyCount: number;
  medianTransferUsd: number;
  p90TransferUsd: number;
  monthlySpendUsd: number;
  transfersLast24h: number;
  recipient24h: Record<string, Recipient24hStats>;
  computedAt: string;
}

const MS_24H = 24 * 60 * 60 * 1000;
const MS_30D = 30 * 24 * 60 * 60 * 1000;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

export function buildBaselineFromHistory(
  history: HistoricalTransfer[],
  source: "live" | "demo" = "live"
): TreasuryBaseline {
  const now = Date.now();
  const amounts = history.map((h) => h.amountUsd).filter((a) => a > 0);

  const last24h = history.filter((h) => now - new Date(h.executedAt).getTime() <= MS_24H);
  const last30d = history.filter((h) => now - new Date(h.executedAt).getTime() <= MS_30D);

  const recipient24h: Record<string, Recipient24hStats> = {};
  for (const h of last24h) {
    const key = h.recipient.toLowerCase();
    if (!recipient24h[key]) recipient24h[key] = { count: 0, sumUsd: 0 };
    recipient24h[key].count += 1;
    recipient24h[key].sumUsd += h.amountUsd;
  }

  return {
    source,
    historyCount: history.length,
    medianTransferUsd: median(amounts),
    p90TransferUsd: percentile(amounts, 90),
    monthlySpendUsd: last30d.reduce((s, h) => s + h.amountUsd, 0),
    transfersLast24h: last24h.length,
    recipient24h,
    computedAt: new Date().toISOString(),
  };
}

function loadDemoBaseline(root: string): HistoricalTransfer[] {
  const path = join(root, "demo", "treasury_baseline.json");
  const raw = JSON.parse(readFileSync(path, "utf-8")) as {
    transfers: HistoricalTransfer[];
  };
  return raw.transfers;
}

export async function loadTreasuryBaseline(
  safeAddress: string,
  root = process.cwd()
): Promise<TreasuryBaseline> {
  let history: HistoricalTransfer[] = [];
  try {
    history = await fetchExecutedSafeTxs(safeAddress);
  } catch {
    history = [];
  }

  if (history.length >= 3) {
    return buildBaselineFromHistory(history, "live");
  }

  if (process.env.USE_DEMO_BASELINE === "true") {
    const demo = loadDemoBaseline(root);
    return buildBaselineFromHistory(demo, "demo");
  }

  return buildBaselineFromHistory(history, "live");
}

export function saveBaselineSnapshot(baseline: TreasuryBaseline, root = process.cwd()) {
  const dir = join(root, "reasoning");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "baseline.json"), JSON.stringify(baseline, null, 2));
}

export function readBaselineSnapshot(root = process.cwd()): TreasuryBaseline | null {
  const path = join(root, "reasoning", "baseline.json");
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf-8")) as TreasuryBaseline;
}
