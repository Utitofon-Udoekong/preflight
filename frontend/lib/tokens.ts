export const METH_ADDRESS = "0xcDA86F58Ff0C1e4480DC2e2A837cc75038c6bf68" as const;
export const USDY_ADDRESS = "0x1cA4e229A88772aDe2c1a84f3e7A7555D500C162" as const;
export const USDT_ADDRESS = "0xDe3D83D4F5A2649B24ff77B0aB160cdCb1517454" as const;

export const erc20Abi = [
  {
    inputs: [{ name: "account", type: "address" }],
    name: "balanceOf",
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;
