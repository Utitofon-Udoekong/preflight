import { writeFileSync } from "fs";
import { join } from "path";

export interface TerminalLine {
  time: string;
  message: string;
}

export interface AgentStatus {
  updatedAt: string;
  terminal: TerminalLine[];
  latestDecision?: {
    state: string;
    reasoning: string;
    targetMethPct: number;
    targetUsdyPct: number;
    reasoningSource: string;
    ipfsCid?: string;
    ipfsGatewayUrl?: string;
    actionHash: string;
    onChainTxHash?: string;
  };
  perception?: {
    ethPrice: number;
    methPrice: number;
    usdyPrice: number;
    sentiment: number;
    volatilityPct: number;
    aum: number;
  };
}

const MAX_TERMINAL_LINES = 80;

export function writeAgentStatus(status: AgentStatus): void {
  const path = join(process.cwd(), "agent_status.json");
  const terminal = status.terminal.slice(-MAX_TERMINAL_LINES);
  writeFileSync(path, JSON.stringify({ ...status, terminal }, null, 2), "utf-8");
}

export function appendTerminal(
  lines: TerminalLine[],
  message: string
): TerminalLine[] {
  const next = [
    ...lines,
    { time: new Date().toISOString().slice(11, 19), message },
  ];
  return next.slice(-MAX_TERMINAL_LINES);
}
