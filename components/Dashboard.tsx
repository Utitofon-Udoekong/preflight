"use client";

import { useEffect, useRef, useState } from "react";
import { createPublicClient, http } from "viem";
import { mantleSepoliaTestnet } from "viem/chains";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";
import {
  AGENT_TOKEN_ID,
  EXPLORER_URL,
  PREFLIGHT_CORE_ADDRESS,
  RPC_URL,
  VERDICT_LABELS,
  preflightCoreAbi,
} from "@/lib/preflight-core";

interface PendingTx {
  id: string;
  description: string;
  amountUsd: number;
  to: string;
  nonce?: number;
}

interface SafePendingResponse {
  configured: boolean;
  safeAddress?: string;
  pending: PendingTx[];
  error?: string;
}

interface Evaluation {
  txId: string;
  description: string;
  verdict: string;
  triggeredRules: string[];
  txHash: string;
  reasoningHash?: string;
  onChainTxHash?: string;
}

interface BaselineSnapshot {
  source: string;
  historyCount: number;
  medianTransferUsd: number;
  monthlySpendUsd: number;
  transfersLast24h: number;
  computedAt: string | null;
}

interface PreflightStatus {
  hasRun?: boolean;
  terminal?: { time: string; message: string }[];
  evaluations?: Evaluation[];
  updatedAt?: string | null;
  baseline?: BaselineSnapshot | null;
}

interface ReasoningPayload {
  llmExplanation?: string;
  llmModel?: string;
}

interface LedgerRow {
  timestamp: number;
  safeAddress: string;
  txHash: string;
  verdict: string;
  ruleFlags: bigint;
}

interface Stats {
  total: number;
  approve: number;
  deny: number;
  flag: number;
  reputation: number;
}

const EMPTY_STATS: Stats = {
  total: 0,
  approve: 0,
  deny: 0,
  flag: 0,
  reputation: 0,
};

async function fetchJson<T>(url: string, ms = 10_000): Promise<T | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function verdictForTx(
  txId: string,
  evalMap: Map<string, Evaluation>,
  ledgerMap: Map<string, string>
): string | undefined {
  const ev = evalMap.get(txId);
  if (ev) return ev.verdict;
  return ledgerMap.get(txId.toLowerCase());
}

export function Dashboard() {
  const { isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [safePending, setSafePending] = useState<SafePendingResponse>({
    configured: false,
    pending: [],
  });
  const [status, setStatus] = useState<PreflightStatus>({ hasRun: false, terminal: [] });
  const [baseline, setBaseline] = useState<BaselineSnapshot | null>(null);
  const [reasoningMap, setReasoningMap] = useState<Record<string, ReasoningPayload>>({});
  const [stats, setStats] = useState<Stats | null>(null);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const loadInFlight = useRef(false);

  useEffect(() => {
    async function loadChainData() {
      const hasContract =
        PREFLIGHT_CORE_ADDRESS &&
        PREFLIGHT_CORE_ADDRESS !== "0x0000000000000000000000000000000000000000";
      if (!hasContract) {
        setStats(null);
        return;
      }

      const address = PREFLIGHT_CORE_ADDRESS as `0x${string}`;
      const client = createPublicClient({
        chain: mantleSepoliaTestnet,
        transport: http(RPC_URL, { timeout: 10_000 }),
      });

      try {
        const agentStats = await withTimeout(
          client.readContract({
            address,
            abi: preflightCoreAbi,
            functionName: "agentStats",
            args: [AGENT_TOKEN_ID],
          }),
          12_000,
          null
        );
        if (agentStats) {
          setStats({
            total: Number(agentStats[0]),
            approve: Number(agentStats[1]),
            deny: Number(agentStats[2]),
            flag: Number(agentStats[3]),
            reputation: Number(agentStats[5]),
          });
        } else {
          setStats(EMPTY_STATS);
        }

        const history = await withTimeout(
          client.readContract({
            address,
            abi: preflightCoreAbi,
            functionName: "getVerdictHistory",
            args: [AGENT_TOKEN_ID],
          }),
          12_000,
          []
        );
        setLedger(
          history.map((v) => ({
            timestamp: Number(v.timestamp),
            safeAddress: v.safeAddress,
            txHash: v.txHash,
            verdict: VERDICT_LABELS[Number(v.verdict)] ?? "UNKNOWN",
            ruleFlags: v.ruleFlags,
          }))
        );
      } catch {
        setStats(EMPTY_STATS);
      }
    }

    async function loadPreflightData() {
      if (loadInFlight.current) return;
      loadInFlight.current = true;

      try {
        const [safeData, statusData, baselineData] = await Promise.all([
          fetchJson<SafePendingResponse>("/api/safe/pending"),
          fetchJson<PreflightStatus>("/api/preflight-status"),
          fetchJson<BaselineSnapshot>("/api/treasury-baseline"),
        ]);

        if (safeData) setSafePending(safeData);
        if (baselineData) setBaseline(baselineData);

        if (statusData) {
          setStatus(statusData);
          const flags = (statusData.evaluations ?? []).filter(
            (e) => e.verdict === "FLAG" && e.reasoningHash
          );
          const fetched: Record<string, ReasoningPayload> = {};
          await Promise.all(
            flags.map(async (e) => {
              if (!e.reasoningHash) return;
              const data = await fetchJson<ReasoningPayload>(
                `/api/reasoning/${e.reasoningHash}`,
                5_000
              );
              if (data) fetched[e.txId] = data;
            })
          );
          setReasoningMap(fetched);
        }
      } finally {
        setLoading(false);
        loadInFlight.current = false;
      }
    }

    void loadChainData();

    if (!isConnected) {
      setLoading(false);
      return;
    }

    setLoading(true);
    loadPreflightData();
    const id = setInterval(loadPreflightData, 20_000);
    return () => clearInterval(id);
  }, [isConnected]);

  const evalMap = new Map((status.evaluations ?? []).map((e) => [e.txId, e]));
  const ledgerMap = new Map(
    ledger.map((row) => [row.txHash.toLowerCase(), row.verdict])
  );
  const hasContract =
    PREFLIGHT_CORE_ADDRESS && PREFLIGHT_CORE_ADDRESS !== "0x0000000000000000000000000000000000000000";
  const terminal = status.terminal ?? [];
  const pending = safePending.pending ?? [];
  const displayBaseline = baseline ?? status.baseline ?? null;

  if (loading && isConnected) {
    return (
      <div className="shell">
        <header className="topbar">
          <div>
            <h1 className="brand-name">Preflight</h1>
            <p className="brand-sub">Treasury checklist · Mantle Sepolia</p>
          </div>
          <ConnectButton />
        </header>
        <p className="muted" style={{ padding: "2rem 0" }}>
          Loading Safe data…
        </p>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1 className="brand-name">Preflight</h1>
          <p className="brand-sub">Treasury checklist for DAO Safes · Mantle Sepolia</p>
          {isConnected && safePending.configured && safePending.safeAddress && (
            <p className="brand-sub mono" style={{ marginTop: "0.35rem", fontSize: "0.72rem" }}>
              Safe {safePending.safeAddress.slice(0, 10)}…{safePending.safeAddress.slice(-6)}
            </p>
          )}
          {isConnected && status.updatedAt && (
            <p className="brand-sub mono" style={{ marginTop: "0.35rem", fontSize: "0.72rem" }}>
              Last agent run {new Date(status.updatedAt).toLocaleString()}
            </p>
          )}
        </div>
        <ConnectButton />
      </header>

      <p className="intro">
        Preflight reads your Safe queue, enforces published rules, detects spending anomalies from
        treasury history, and logs every <strong>APPROVE / DENY / FLAG</strong> verdict on-chain —
        with AI explanations for flagged transactions.
      </p>

      {stats !== null && stats.total > 0 && (
        <div className="stats">
          <div className="stat">
            <p className="stat-label">Verdicts</p>
            <p className="stat-value">{stats.total}</p>
          </div>
          <div className="stat">
            <p className="stat-label">Approved</p>
            <p className="stat-value" style={{ color: "var(--approve)" }}>
              {stats.approve}
            </p>
          </div>
          <div className="stat">
            <p className="stat-label">Denied</p>
            <p className="stat-value" style={{ color: "var(--deny)" }}>
              {stats.deny}
            </p>
          </div>
          <div className="stat">
            <p className="stat-label">Flagged</p>
            <p className="stat-value" style={{ color: "var(--flag)" }}>
              {stats.flag}
            </p>
          </div>
          <div className="stat">
            <p className="stat-label">Reputation</p>
            <p className="stat-value">{stats.reputation || "—"}</p>
          </div>
        </div>
      )}

      {!isConnected ? (
        <div className="connect-panel">
          <p className="connect-title">Connect wallet to view Safe data</p>
          <p className="connect-desc">
            Treasury baseline, pending Safe inbox, and agent activity are shown after you connect a
            wallet on Mantle Sepolia.
          </p>
        </div>
      ) : loading ? (
        <p className="section-empty">Loading Safe data…</p>
      ) : (
        <>
          <h2 className="section-title">Treasury baseline</h2>
          {!displayBaseline || displayBaseline.source === "none" ? (
            <p className="section-empty">
              No baseline yet. Run <code className="mono">npm run runner:once</code> after Safe
              history exists, or set <code className="mono">USE_DEMO_BASELINE=true</code> for demo
              seed.
            </p>
          ) : (
            <div className="baseline-panel">
              <p className="baseline-line">
                Source: <strong>{displayBaseline.source}</strong> · {displayBaseline.historyCount}{" "}
                historical txs
              </p>
              <p className="baseline-line">
                Median transfer: ${displayBaseline.medianTransferUsd.toLocaleString()} · 30d spend: $
                {displayBaseline.monthlySpendUsd.toLocaleString()} · 24h transfers:{" "}
                {displayBaseline.transfersLast24h}
              </p>
            </div>
          )}

          <hr className="section-rule" />
          <h2 className="section-title">Pending Safe inbox</h2>
          {!safePending.configured ? (
            <p className="section-empty">
              No Safe configured. Set <code className="mono">SAFE_ADDRESS</code> in root{" "}
              <code className="mono">.env</code>.
            </p>
          ) : pending.length === 0 ? (
            <p className="section-empty">
              No pending transactions in the queue.
              {safePending.error ? ` (${safePending.error})` : ""}
            </p>
          ) : (
            <ul className="inbox">
              {pending.map((tx) => {
                const verdict = verdictForTx(tx.id, evalMap, ledgerMap);
                const ev = evalMap.get(tx.id);
                const reasoning = reasoningMap[tx.id];
                return (
                  <li key={tx.id} className="inbox-item">
                    <div>
                      <p className="inbox-desc">{tx.description}</p>
                      <p className="inbox-meta">
                        {tx.id.slice(0, 14)}… · ${tx.amountUsd.toLocaleString()} ·{" "}
                        {tx.to.slice(0, 10)}…
                        {tx.nonce !== undefined ? ` · nonce ${tx.nonce}` : ""}
                      </p>
                      {ev?.triggeredRules?.length ? (
                        <p className="rules">Rules: {ev.triggeredRules.join(", ")}</p>
                      ) : null}
                      {verdict === "FLAG" && reasoning?.llmExplanation && (
                        <p className="ai-reason">AI: {reasoning.llmExplanation}</p>
                      )}
                    </div>
                    {verdict && <span className={`verdict verdict--${verdict}`}>{verdict}</span>}
                  </li>
                );
              })}
            </ul>
          )}

          <hr className="section-rule" />
          <h2 className="section-title">Agent activity</h2>
          {terminal.length === 0 ? (
            <p className="section-empty">
              No agent activity yet. Run <code className="mono">npm run runner:once</code> from the
              repo root.
            </p>
          ) : (
            <ul className="terminal">
              {terminal.map((line, i) => (
                <li key={i} className="terminal-line">
                  <span className="terminal-time mono">{line.time}</span>
                  <span>{line.message}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <hr className="section-rule" />
      <h2 className="section-title">On-chain verdict ledger</h2>
      {ledger.length === 0 ? (
        <p className="section-empty">No verdicts logged yet.</p>
      ) : (
        <table className="ledger">
          <thead>
            <tr>
              <th>Time</th>
              <th>Verdict</th>
              <th>Tx hash</th>
              <th>Rules</th>
            </tr>
          </thead>
          <tbody>
            {ledger
              .slice()
              .reverse()
              .map((row, i) => (
                <tr key={i}>
                  <td className="mono muted">
                    {new Date(row.timestamp * 1000).toLocaleString()}
                  </td>
                  <td>
                    <span className={`verdict verdict--${row.verdict}`}>{row.verdict}</span>
                  </td>
                  <td className="mono">{row.txHash.slice(0, 14)}…</td>
                  <td className="mono muted">0x{row.ruleFlags.toString(16)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      )}

      <footer className="footer">
        {hasContract && PREFLIGHT_CORE_ADDRESS && (
          <a
            href={`${EXPLORER_URL}/address/${PREFLIGHT_CORE_ADDRESS}`}
            target="_blank"
            rel="noreferrer"
          >
            PreflightCore contract
          </a>
        )}
        <span>Mantle Sepolia · ERC-8004 · Treasury preflight agent</span>
      </footer>
    </div>
  );
}
