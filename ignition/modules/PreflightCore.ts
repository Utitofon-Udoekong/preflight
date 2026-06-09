import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const DEFAULT_TOKEN_URI =
  "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

export default buildModule("PreflightCoreModule", (m) => {
  const initialOwner = m.getAccount(0);
  const agentWallet = m.getParameter("agentWallet", initialOwner);
  const tokenURI = m.getParameter("tokenURI", DEFAULT_TOKEN_URI);

  const preflightCore = m.contract("PreflightCore", [initialOwner]);
  m.call(preflightCore, "mintAgentNFT", [initialOwner, agentWallet, tokenURI]);

  return { preflightCore };
});
