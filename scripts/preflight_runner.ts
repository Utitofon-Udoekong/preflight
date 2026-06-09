import * as dotenv from "dotenv";
import { createPublicClient, createWalletClient, http, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { mantleSepoliaTestnet } from "viem/chains";
import {
  evaluateTx,
  loadPendingTxs,
  loadPreflightRules,
  verdictToEnum,
  type PendingTx,
} from "./lib/evaluate.js";
import { explainFlag } from "./lib/llm-reason.js";
import { writeReasoning, type ReasoningPayload } from "./lib/reasoning-store.js";
import {
  appendTerminal,
  evaluationToStatusEntry,
  readPreflightStatus,
  writePreflightStatus,
  type PreflightStatus,
} from "./lib/preflight-status.js";
import { loadTreasuryBaseline, saveBaselineSnapshot } from "./lib/treasury-baseline.js";

dotenv.config();

const preflightCoreAbi = [
  {
    inputs: [
      { name: "tokenId", type: "uint256" },
      { name: "safeAddress", type: "address" },
      { name: "txHash", type: "bytes32" },
      { name: "verdict", type: "uint8" },
      { name: "ruleFlags", type: "uint256" },
      { name: "reasoningHash", type: "bytes32" },
    ],
    name: "logVerdict",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
] as const;

const DRY_RUN = process.env.DRY_RUN !== "false";
const once = process.argv.includes("--once");

async function enrichAndStoreReasoning(
  tx: PendingTx,
  result: ReturnType<typeof evaluateTx>,
  baseline: Awaited<ReturnType<typeof loadTreasuryBaseline>>
) {
  let llmExplanation: string | undefined;
  let llmModel: string | undefined;

  if (result.verdict === "FLAG") {
    const { explanation, model } = await explainFlag(tx, result.triggeredRules, baseline);
    llmExplanation = explanation;
    llmModel = model;
  }

  const payload: ReasoningPayload = {
    txId: tx.id,
    verdict: result.verdict,
    triggeredRules: result.triggeredRules,
    description: tx.description,
    amountUsd: tx.amountUsd,
    recipient: tx.recipient ?? tx.to,
    baseline: {
      source: baseline.source,
      medianTransferUsd: baseline.medianTransferUsd,
      monthlySpendUsd: baseline.monthlySpendUsd,
      transfersLast24h: baseline.transfersLast24h,
    },
    llmExplanation,
    llmModel,
    evaluatedAt: new Date().toISOString(),
  };

  const reasoningHash = writeReasoning(payload);
  return { ...result, reasoningHash, reasoning: { ...result.reasoning, llmExplanation, llmModel } };
}

async function runCycle() {
  const rules = loadPreflightRules();
  const previous = readPreflightStatus();
  const evaluatedIds = new Set(previous.evaluatedIds);
  const terminal: { time: string; message: string }[] = [];
  const evaluations: PreflightStatus["evaluations"] = [];
  const newlyEvaluated: string[] = [];

  const safeAddress = process.env.SAFE_ADDRESS;
  let baseline = {
    source: "live" as const,
    historyCount: 0,
    medianTransferUsd: 0,
    p90TransferUsd: 0,
    monthlySpendUsd: 0,
    transfersLast24h: 0,
    recipient24h: {},
    computedAt: new Date().toISOString(),
  };

  if (safeAddress && process.env.USE_FIXTURES !== "true") {
    try {
      baseline = await loadTreasuryBaseline(safeAddress);
      saveBaselineSnapshot(baseline);
      appendTerminal(
        terminal,
        `baseline: ${baseline.source} (${baseline.historyCount} txs, median $${baseline.medianTransferUsd.toLocaleString()})`
      );
    } catch (e) {
      appendTerminal(terminal, `baseline fetch failed: ${(e as Error).message}`);
    }
  }

  let inbox;
  try {
    inbox = await loadPendingTxs();
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }

  inbox.sort((a, b) => (a.nonce ?? 0) - (b.nonce ?? 0));

  const toProcess = inbox.filter((tx) => !evaluatedIds.has(tx.id));

  appendTerminal(terminal, `Safe pending: ${inbox.length} total, ${toProcess.length} new`);
  appendTerminal(
    terminal,
    `Preflight v${rules.version} — max transfer $${rules.maxSingleTransferUsd.toLocaleString()}`
  );

  if (toProcess.length === 0) {
    appendTerminal(terminal, "No new pending transactions to evaluate");
  }

  const preflightAddress = process.env.PREFLIGHT_CORE_ADDRESS as Address | undefined;
  const tokenId = BigInt(process.env.AGENT_TOKEN_ID || "1");
  const pk = process.env.PRIVATE_KEY as Hex | undefined;
  const rpc = process.env.RPC_URL || "https://rpc.sepolia.mantle.xyz";

  let walletClient;
  let publicClient;

  if (preflightAddress && pk && !DRY_RUN) {
    const account = privateKeyToAccount(pk);
    publicClient = createPublicClient({ chain: mantleSepoliaTestnet, transport: http(rpc) });
    walletClient = createWalletClient({ account, chain: mantleSepoliaTestnet, transport: http(rpc) });
  }

  const priorInCycle: PendingTx[] = [];

  for (const tx of toProcess) {
    let result = evaluateTx(tx, rules, {
      baseline,
      allPending: inbox,
      priorInCycle,
    });

    result = await enrichAndStoreReasoning(tx, result, baseline);

    appendTerminal(
      terminal,
      `${result.verdict} — ${tx.description.slice(0, 70)}${tx.description.length > 70 ? "…" : ""}`
    );
    if (result.triggeredRules.length) {
      appendTerminal(terminal, `  rules: ${result.triggeredRules.join(", ")}`);
    }
    if (result.verdict === "FLAG" && result.reasoning.llmExplanation) {
      const snippet = String(result.reasoning.llmExplanation).slice(0, 90);
      appendTerminal(terminal, `  AI: ${snippet}${String(result.reasoning.llmExplanation).length > 90 ? "…" : ""}`);
    }

    let onChainTxHash: string | undefined;

    if (walletClient && publicClient && preflightAddress) {
      try {
        const hash = await walletClient.writeContract({
          address: preflightAddress,
          abi: preflightCoreAbi,
          functionName: "logVerdict",
          args: [
            tokenId,
            tx.safeAddress as Address,
            result.txHash,
            verdictToEnum(result.verdict),
            BigInt(result.ruleFlags),
            result.reasoningHash,
          ],
        });
        await publicClient.waitForTransactionReceipt({ hash });
        onChainTxHash = hash;
        appendTerminal(terminal, `  on-chain log ${hash.slice(0, 12)}…`);
      } catch (e) {
        appendTerminal(terminal, `  chain write failed: ${(e as Error).message}`);
      }
    } else if (DRY_RUN) {
      appendTerminal(terminal, "  dry-run — skipped on-chain log");
    }

    evaluations.push(evaluationToStatusEntry(tx, result, onChainTxHash));
    newlyEvaluated.push(tx.id);
    priorInCycle.push(tx);
  }

  const status: PreflightStatus = {
    hasRun: true,
    updatedAt: new Date().toISOString(),
    evaluatedIds: [...evaluatedIds, ...newlyEvaluated],
    evaluations: [...previous.evaluations, ...evaluations],
    terminal,
    baseline: {
      source: baseline.source,
      historyCount: baseline.historyCount,
      medianTransferUsd: baseline.medianTransferUsd,
      monthlySpendUsd: baseline.monthlySpendUsd,
      transfersLast24h: baseline.transfersLast24h,
      computedAt: baseline.computedAt,
    },
  };
  writePreflightStatus(status);
  console.log(JSON.stringify(status, null, 2));
}

runCycle()
  .then(() => {
    if (!once) {
      const interval = Number(process.env.RUNNER_INTERVAL_MS || 300_000);
      setInterval(runCycle, interval);
      console.log(`Preflight runner scheduled every ${interval}ms`);
    }
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
