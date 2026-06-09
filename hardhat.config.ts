import "dotenv/config";
import { configVariable, defineConfig } from "hardhat/config";
import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";

/**
 * Hardhat 3 — scaffolded from `npx hardhat --init` (TypeScript + Mocha + Ethers + Ignition).
 * @see https://hardhat.org/docs/getting-started
 */
export default defineConfig({
  plugins: [hardhatToolboxMochaEthers],
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    hardhatMainnet: {
      type: "edr-simulated",
      chainType: "l1",
    },
    mantleSepolia: {
      type: "http",
      chainType: "l1",
      url: configVariable("RPC_URL"),
      chainId: 5003,
      accounts: [configVariable("PRIVATE_KEY")],
      timeout: 60_000,
    },
  },
  verify: {
    etherscan: {
      apiKey: configVariable("MANTLESCAN_API_KEY"),
      customChains: [
        {
          network: "mantleSepolia",
          chainId: 5003,
          urls: {
            apiURL: "https://explorer.sepolia.mantle.xyz/api",
            browserURL: "https://explorer.sepolia.mantle.xyz",
          },
        },
      ],
    },
  },
});
