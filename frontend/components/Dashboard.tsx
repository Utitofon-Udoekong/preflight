"use client";

import { useEffect, useState } from "react";
import { createPublicClient, formatUnits, http } from "viem";
import { mantleSepoliaTestnet } from "viem/chains";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  AGENT_CORE_ADDRESS,
  AGENT_TOKEN_ID,
  agentCoreAbi,
  RPC_URL,
  VAULT_ADDRESS,
} from "@/lib/agent-core";
import { METH_ADDRESS, USDY_ADDRESS, USDT_ADDRESS, erc20Abi } from "@/lib/tokens";
import { CogStream, type TerminalLine } from "./CogStream";
import { PortfolioChart, type PortfolioSlice } from "./PortfolioChart";
import { BenchmarkTable, type BenchmarkRow } from "./BenchmarkTable";
import { VerificationStrip } from "./VerificationStrip";

interface AgentStatusResponse {
  terminal?: TerminalLine[];
  latestDecision?: {
    targetMethPct: number;
    targetUsdyPct: number;
    state: string;
    onChainTxHash?: string;
  };
  perception?: { aum: number };
}

export function Dashboard() {
  const [terminal, setTerminal] = useState<TerminalLine[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioSlice[]>([
    { name: "mETH", value: 50 },
    { name: "USDY", value: 50 },
    { name: "Hedge", value: 0 },
  ]);
  const [target, setTarget] = useState<{ meth: number; usdy: number } | undefined>();
  const [benchmarks, setBenchmarks] = useState<BenchmarkRow[]>([]);
  const [stats, setStats] = useState({ reputation: 50, trades: 0, aum: 0 });

  useEffect(() => {
    async function load() {
      try {
        const statusRes = await fetch("/api/agent-status");
        if (statusRes.ok) {
          const status = (await statusRes.json()) as AgentStatusResponse;
          if (status.terminal) setTerminal(status.terminal);
          if (status.latestDecision) {
            setTarget({
              meth: status.latestDecision.targetMethPct,
              usdy: status.latestDecision.targetUsdyPct,
            });
          }
          if (status.perception?.aum) {
            setStats((s) => ({ ...s, aum: status.perception!.aum }));
          }
        }
      } catch {
        /* optional file */
      }

      if (!AGENT_CORE_ADDRESS || AGENT_CORE_ADDRESS === "0x0000000000000000000000000000000000000000") {
        return;
      }

      const client = createPublicClient({
        chain: mantleSepoliaTestnet,
        transport: http(RPC_URL),
      });

      try {
        const agentStats = await client.readContract({
          address: AGENT_CORE_ADDRESS,
          abi: agentCoreAbi,
          functionName: "agentStats",
          args: [AGENT_TOKEN_ID],
        });
        setStats({
          reputation: Number(agentStats[4]),
          trades: Number(agentStats[2]),
          aum: Number(agentStats[0]) / 1e6 || stats.aum,
        });

        const history = await client.readContract({
          address: AGENT_CORE_ADDRESS,
          abi: agentCoreAbi,
          functionName: "getDecisionHistory",
          args: [AGENT_TOKEN_ID],
        });
        setBenchmarks(
          history.map((d) => ({
            timestamp: Number(d.timestamp),
            actionHash: d.actionHash,
            payload: d.payload,
          }))
        );
      } catch (e) {
        console.warn("Chain read failed", e);
      }

      if (VAULT_ADDRESS && VAULT_ADDRESS !== "0x0000000000000000000000000000000000000000") {
        try {
          const [meth, usdy, usdt] = await Promise.all([
            client.readContract({
              address: METH_ADDRESS,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [VAULT_ADDRESS],
            }),
            client.readContract({
              address: USDY_ADDRESS,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [VAULT_ADDRESS],
            }),
            client.readContract({
              address: USDT_ADDRESS,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [VAULT_ADDRESS],
            }),
          ]);
          const m = Number(formatUnits(meth, 18));
          const u = Number(formatUnits(usdy, 18));
          const t = Number(formatUnits(usdt, 6));
          const total = m + u + t || 1;
          setPortfolio([
            { name: "mETH", value: (m / total) * 100 },
            { name: "USDY", value: (u / total) * 100 },
            { name: "USDT", value: (t / total) * 100 },
          ]);
        } catch {
          /* simulated balances on dashboard */
        }
      }
    }

    load();
    const id = setInterval(load, 20_000);
    return () => clearInterval(id);
  }, []);

  return (
    <main className="dashboard-grid">
      <header
        className="panel full-width"
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1rem",
        }}
      >
        <div>
          <h1 style={{ fontSize: "1.75rem", letterSpacing: "-0.02em" }}>Aegis</h1>
          <p className="muted" style={{ marginTop: "0.25rem" }}>
            Autonomous mETH–USDY yield optimizer · AI &amp; RWA · Mantle
          </p>
          <p className="mono muted" style={{ marginTop: "0.5rem", fontSize: "0.8rem" }}>
            Reputation {stats.reputation}/100 · {stats.trades} on-chain decisions
            {stats.aum > 0 ? ` · ~$${stats.aum.toLocaleString()} AUM` : ""}
          </p>
        </div>
        <ConnectButton />
      </header>

      <PortfolioChart current={portfolio} target={target} />
      <CogStream lines={terminal} />
      <BenchmarkTable rows={benchmarks} />
      <VerificationStrip />
    </main>
  );
}
