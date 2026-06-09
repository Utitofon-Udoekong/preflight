import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { mantleSepoliaTestnet } from "wagmi/chains";

export const wagmiClient = getDefaultConfig({
  appName: "Preflight",
  projectId: "YOUR_WALLET_CONNECT_PROJECT_ID",
  chains: [mantleSepoliaTestnet],
  ssr: true,
});
