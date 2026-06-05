export const agentCoreAbi = [
  {
    inputs: [{ name: "tokenId", type: "uint256" }],
    name: "agentStats",
    outputs: [
      { name: "totalAUM", type: "uint256" },
      { name: "lifetimeYieldUSD", type: "int256" },
      { name: "totalTrades", type: "uint256" },
      { name: "lastUpdated", type: "uint256" },
      { name: "reputationScore", type: "uint256" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ name: "tokenId", type: "uint256" }],
    name: "getDecisionHistory",
    outputs: [
      {
        components: [
          { name: "timestamp", type: "uint256" },
          { name: "actionHash", type: "bytes32" },
          { name: "payload", type: "uint256" },
        ],
        name: "",
        type: "tuple[]",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
] as const;

export const AGENT_CORE_ADDRESS = process.env.NEXT_PUBLIC_AGENT_CORE_ADDRESS as `0x${string}` | undefined;
export const AGENT_TOKEN_ID = BigInt(process.env.NEXT_PUBLIC_AGENT_TOKEN_ID || "1");
export const VAULT_ADDRESS = process.env.NEXT_PUBLIC_VAULT_ADDRESS as `0x${string}` | undefined;
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://rpc.sepolia.mantle.xyz";
export const EXPLORER_URL = process.env.NEXT_PUBLIC_EXPLORER_URL || "https://explorer.sepolia.mantle.xyz";
