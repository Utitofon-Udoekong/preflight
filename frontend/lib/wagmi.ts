import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { mantleSepoliaTestnet } from "viem/chains";

export const wagmiConfig = getDefaultConfig({
  appName: "Aegis Dashboard",
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "aegis-demo-placeholder",
  chains: [mantleSepoliaTestnet],
  ssr: true,
});
