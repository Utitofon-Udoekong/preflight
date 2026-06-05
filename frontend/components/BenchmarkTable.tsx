"use client";

import { decodePayload } from "@/lib/decodePayload";
import { EXPLORER_URL } from "@/lib/agent-core";

export interface BenchmarkRow {
  timestamp: number;
  actionHash: string;
  payload: bigint;
}

export function BenchmarkTable({ rows }: { rows: BenchmarkRow[] }) {
  return (
    <section className="panel full-width">
      <h2 style={{ marginBottom: "0.75rem", fontSize: "1.1rem" }}>On-chain benchmark ledger</h2>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr className="muted" style={{ textAlign: "left" }}>
              <th style={{ padding: "0.5rem" }}>Time</th>
              <th style={{ padding: "0.5rem" }}>State</th>
              <th style={{ padding: "0.5rem" }}>Targets</th>
              <th style={{ padding: "0.5rem" }}>Reasoning hash</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted" style={{ padding: "1rem" }}>
                  No decisions logged yet. Run the agent runner after deploy.
                </td>
              </tr>
            ) : (
              rows
                .slice()
                .reverse()
                .map((row, i) => {
                  const { state, targetMETHWeight, targetUSDYWeight } = decodePayload(
                    BigInt(row.payload)
                  );
                  const date = new Date(Number(row.timestamp) * 1000).toLocaleString();
                  const hashShort = `${row.actionHash.slice(0, 10)}…`;
                  return (
                    <tr key={i} style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                      <td className="mono" style={{ padding: "0.5rem" }}>
                        {date}
                      </td>
                      <td style={{ padding: "0.5rem", color: "var(--accent-mantle)" }}>{state}</td>
                      <td className="mono" style={{ padding: "0.5rem" }}>
                        {targetMETHWeight}% mETH / {targetUSDYWeight}% USDY
                      </td>
                      <td className="mono" style={{ padding: "0.5rem" }}>
                        <a
                          href={`${EXPLORER_URL}`}
                          title={row.actionHash}
                          style={{ cursor: "default" }}
                        >
                          {hashShort}
                        </a>
                      </td>
                    </tr>
                  );
                })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
