import {
  createPublicClient,
  createWalletClient,
  http,
  encodeAbiParameters,
  parseAbiParameters,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { mantleSepoliaTestnet } from "viem/chains";
import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";
import { runReasoningCycle } from "./lib/reasoning.js";
import { encodePayload } from "./lib/rules.js";
import { pinDecisionToIpfs, fallbackActionHash } from "./lib/ipfs.js";
import { executeByrealActions } from "./lib/byreal.js";
import {
  appendTerminal,
  writeAgentStatus,
  type TerminalLine,
} from "./lib/agent-status.js";

dotenv.config();

const erc20Abi = [
  {
    inputs: [{ name: "account", type: "address" }],
    name: "balanceOf",
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

const agentCoreAbi = [
  {
    inputs: [
      { name: "tokenId", type: "uint256" },
      { name: "source", type: "string" },
      { name: "actionHash", type: "bytes32" },
      { name: "payload", type: "uint256" },
      { name: "payloadData", type: "bytes" },
    ],
    name: "triggerExecutionHook",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
] as const;

const METH_ADDRESS = "0xcDA86F58Ff0C1e4480DC2e2A837cc75038c6bf68" as Address;
const USDY_ADDRESS = "0x1cA4e229A88772aDe2c1a84f3e7A7555D500C162" as Address;
const USDT_ADDRESS = "0xDe3D83D4F5A2649B24ff77B0aB160cdCb1517454" as Address;

const ETH_FEED_ID = "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace";
const USDY_FEED_ID = "e393449f6aff8a4b6d3e1165a7c9ebec103685f3b41e60db4277b5b6d10e7326";
const METH_FEED_ID = "fbc9c3a716650b6e24ab22ab85b1c0ef4141b18f4590cc0b986e2f9064cf73d6";

const CYCLE_MS = Number(process.env.RUNNER_INTERVAL_MS || 600_000);

async function fetchPythPrices() {
  try {
    const url = `https://hermes.pyth.network/v2/updates/price/latest?ids[]=0x${ETH_FEED_ID}&ids[]=0x${USDY_FEED_ID}&ids[]=0x${METH_FEED_ID}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Pyth API ${response.status}`);
    const data = (await response.json()) as { parsed: { id: string; price: { price: string; expo: number } }[] };
    const prices: Record<string, number> = {};
    for (const item of data.parsed) {
      const rawPrice = BigInt(item.price.price);
      const expo = Number(item.price.expo);
      prices[item.id.replace("0x", "")] = Number(rawPrice) * Math.pow(10, expo);
    }
    return {
      eth: prices[ETH_FEED_ID] || 3500,
      usdy: prices[USDY_FEED_ID] || 1,
      meth: prices[METH_FEED_ID] || 3520,
    };
  } catch (error) {
    console.warn("Pyth fetch failed, using fallbacks:", error);
    return { eth: 3500, usdy: 1, meth: 3520 };
  }
}

function getSentimentScore(): number {
  if (process.env.SENTIMENT) return parseFloat(process.env.SENTIMENT);
  const stateFile = path.join(process.cwd(), "sentiment_state.json");
  let current = 0.1;
  try {
    if (fs.existsSync(stateFile)) current = JSON.parse(fs.readFileSync(stateFile, "utf-8")).sentiment;
  } catch {
    /* ignore */
  }
  current = Math.max(-1, Math.min(1, current + (Math.random() - 0.5) * 0.2));
  fs.writeFileSync(stateFile, JSON.stringify({ sentiment: current }));
  return current;
}

function getVolatility(): number {
  if (process.env.VOLATILITY) return parseFloat(process.env.VOLATILITY);
  const stateFile = path.join(process.cwd(), "vol_state.json");
  let current = 0.06;
  try {
    if (fs.existsSync(stateFile)) current = JSON.parse(fs.readFileSync(stateFile, "utf-8")).vol;
  } catch {
    /* ignore */
  }
  current = Math.max(0.02, Math.min(0.25, current + (Math.random() - 0.5) * 0.03));
  fs.writeFileSync(stateFile, JSON.stringify({ vol: current }));
  return current;
}

async function run() {
  console.log("=== AEGIS AUTONOMOUS RUNNER STARTED ===");

  const rpcUrl = process.env.RPC_URL || "https://rpc.sepolia.mantle.xyz";
  const privateKey = process.env.PRIVATE_KEY as Hex | undefined;
  const agentCoreAddress = process.env.AGENT_CORE_ADDRESS as Address | undefined;
  const tokenId = BigInt(process.env.AGENT_TOKEN_ID || "1");
  const vaultAddress = (process.env.VAULT_ADDRESS ||
    (privateKey ? privateKeyToAccount(privateKey).address : "0x0000000000000000000000000000000000000000")) as Address;

  const publicClient = createPublicClient({
    chain: mantleSepoliaTestnet,
    transport: http(rpcUrl),
  });

  let terminal: TerminalLine[] = [];
  const once = process.argv.includes("--once");

  async function executionCycle() {
    terminal = appendTerminal(terminal, "Execution cycle started");
    try {
      terminal = appendTerminal(terminal, "Perceiving on-chain state & oracles…");

      let methBalance = 12n * 10n ** 18n;
      let usdyBalance = 40_000n * 10n ** 18n;
      let usdtBalance = 5_000n * 10n ** 6n;

      try {
        methBalance = await publicClient.readContract({
          address: METH_ADDRESS,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [vaultAddress],
        });
        usdyBalance = await publicClient.readContract({
          address: USDY_ADDRESS,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [vaultAddress],
        });
        usdtBalance = await publicClient.readContract({
          address: USDT_ADDRESS,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [vaultAddress],
        });
      } catch {
        terminal = appendTerminal(terminal, "Using simulated vault balances");
      }

      const pythPrices = await fetchPythPrices();
      const sentiment = getSentimentScore();
      const vol_24 = getVolatility();

      const mEthValue = (Number(methBalance) / 1e18) * pythPrices.meth;
      const usdyValue = (Number(usdyBalance) / 1e18) * pythPrices.usdy;
      const usdtValue = Number(usdtBalance) / 1e6;
      const totalAum = mEthValue + usdyValue + usdtValue;

      terminal = appendTerminal(
        terminal,
        `ETH $${pythPrices.eth.toFixed(0)} · Sent ${sentiment.toFixed(2)} · Vol ${(vol_24 * 100).toFixed(1)}% · AUM $${totalAum.toFixed(0)}`
      );

      const marketInputs = {
        eth_price: pythPrices.eth,
        meth_price: pythPrices.meth,
        usdy_price: pythPrices.usdy,
        sentiment,
        volatility: vol_24,
        aum: totalAum,
      };

      terminal = appendTerminal(terminal, "Reasoning (LLM + guardrails)…");
      const { decision, source } = await runReasoningCycle(marketInputs);
      terminal = appendTerminal(
        terminal,
        `→ ${decision.state} · mETH ${decision.targetMETHWeight / 100}% · USDY ${decision.targetUSDYWeight / 100}% [${source}]`
      );

      const decisionObject = {
        timestamp: Math.floor(Date.now() / 1000),
        inputs: marketInputs,
        decision: {
          state: decision.state,
          reasoning: decision.reasoning,
          target_meth_weight: decision.targetMETHWeight,
          target_usdy_weight: decision.targetUSDYWeight,
          clmm_action: decision.clmmAction,
          perp_action: decision.perpAction,
        },
        reasoning_source: source,
      };

      const decisionStr = JSON.stringify(decisionObject);
      const ipfsPin = await pinDecisionToIpfs(decisionObject);
      const actionHash = ipfsPin?.actionHash ?? fallbackActionHash(decisionStr);
      const payload = encodePayload(decision);

      const payloadData = encodeAbiParameters(
        parseAbiParameters("string, string, uint256"),
        [
          decision.clmmAction.action,
          decision.perpAction.action,
          BigInt(Math.floor(decision.perpAction.size_usd * 100)),
        ]
      );

      terminal = appendTerminal(terminal, "Action phase — Byreal tools…");
      const byrealResult = await executeByrealActions(decision.clmmAction, decision.perpAction);
      for (const log of byrealResult.logs) {
        terminal = appendTerminal(terminal, log);
      }

      let onChainTxHash: string | undefined;
      if (privateKey && agentCoreAddress) {
        terminal = appendTerminal(terminal, "Logging on-chain via AgentCore…");
        const account = privateKeyToAccount(privateKey);
        const walletClient = createWalletClient({
          account,
          chain: mantleSepoliaTestnet,
          transport: http(rpcUrl),
        });
        onChainTxHash = await walletClient.writeContract({
          address: agentCoreAddress,
          abi: agentCoreAbi,
          functionName: "triggerExecutionHook",
          args: [tokenId, "aegis-runner", actionHash, payload, payloadData],
        });
        terminal = appendTerminal(terminal, `Tx ${onChainTxHash.slice(0, 10)}…`);
      } else {
        terminal = appendTerminal(terminal, "DRY RUN — no on-chain tx (missing key or contract)");
      }

      writeAgentStatus({
        updatedAt: new Date().toISOString(),
        terminal,
        perception: {
          ethPrice: pythPrices.eth,
          methPrice: pythPrices.meth,
          usdyPrice: pythPrices.usdy,
          sentiment,
          volatilityPct: vol_24 * 100,
          aum: totalAum,
        },
        latestDecision: {
          state: decision.state,
          reasoning: decision.reasoning,
          targetMethPct: decision.targetMETHWeight / 100,
          targetUsdyPct: decision.targetUSDYWeight / 100,
          reasoningSource: source,
          ipfsCid: ipfsPin?.cid,
          ipfsGatewayUrl: ipfsPin?.gatewayUrl,
          actionHash,
          onChainTxHash,
        },
      });

      console.log("Cycle complete.", decision.state, source);
    } catch (error) {
      console.error("Cycle error:", error);
      terminal = appendTerminal(terminal, `Error: ${error instanceof Error ? error.message : String(error)}`);
      writeAgentStatus({ updatedAt: new Date().toISOString(), terminal });
    }
  }

  await executionCycle();
  if (!once) {
    setInterval(executionCycle, CYCLE_MS);
    console.log(`Scheduler active (${CYCLE_MS / 1000}s interval).`);
  } else {
    setTimeout(() => process.exit(0), 200);
  }
}

run().catch(console.error);
