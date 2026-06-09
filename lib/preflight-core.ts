export const preflightCoreAbi = [
  {
    inputs: [{ name: "tokenId", type: "uint256" }],
    name: "agentStats",
    outputs: [
      { name: "totalVerdicts", type: "uint256" },
      { name: "approveCount", type: "uint256" },
      { name: "denyCount", type: "uint256" },
      { name: "flagCount", type: "uint256" },
      { name: "lastUpdated", type: "uint256" },
      { name: "reputationScore", type: "uint256" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ name: "tokenId", type: "uint256" }],
    name: "getVerdictHistory",
    outputs: [
      {
        components: [
          { name: "timestamp", type: "uint256" },
          { name: "safeAddress", type: "address" },
          { name: "txHash", type: "bytes32" },
          { name: "verdict", type: "uint8" },
          { name: "ruleFlags", type: "uint256" },
          { name: "reasoningHash", type: "bytes32" },
        ],
        name: "",
        type: "tuple[]",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
] as const;

export const PREFLIGHT_CORE_ADDRESS = process.env.NEXT_PUBLIC_PREFLIGHT_CORE_ADDRESS as
  | `0x${string}`
  | undefined;
export const AGENT_TOKEN_ID = BigInt(process.env.NEXT_PUBLIC_AGENT_TOKEN_ID || "1");
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://rpc.sepolia.mantle.xyz";
export const EXPLORER_URL =
  process.env.NEXT_PUBLIC_EXPLORER_URL || "https://explorer.sepolia.mantle.xyz";

export const VERDICT_LABELS = ["APPROVE", "DENY", "FLAG"] as const;
