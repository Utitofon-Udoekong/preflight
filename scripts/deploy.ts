import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import hre from "hardhat";

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", hre.ethers.formatEther(balance), "MNT");

  const AgentCore = await hre.ethers.getContractFactory("AgentCore");
  const agentCore = await AgentCore.deploy(deployer.address);
  await agentCore.waitForDeployment();

  const agentCoreAddress = await agentCore.getAddress();
  console.log("AgentCore deployed to:", agentCoreAddress);

  const agentWallet =
    process.env.AGENT_WALLET_ADDRESS && process.env.AGENT_WALLET_ADDRESS !== "0x0000000000000000000000000000000000000000"
      ? process.env.AGENT_WALLET_ADDRESS
      : deployer.address;

  const tokenURI =
    process.env.AGENT_TOKEN_URI ||
    "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

  const mintTx = await agentCore.mintAgentNFT(deployer.address, agentWallet, tokenURI);
  const receipt = await mintTx.wait();

  let tokenId = 1n;
  const mintedEvent = receipt?.logs
    ?.map((log) => {
      try {
        return agentCore.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .find((parsed) => parsed?.name === "AgentMinted");

  if (mintedEvent?.args?.tokenId) {
    tokenId = BigInt(mintedEvent.args.tokenId);
  }

  console.log("Agent NFT minted — tokenId:", tokenId.toString());
  console.log("Agent wallet:", agentWallet);

  const deploymentsDir = join(process.cwd(), "deployments");
  if (!existsSync(deploymentsDir)) {
    mkdirSync(deploymentsDir, { recursive: true });
  }

  const network = hre.network.name;
  const deployment = {
    network,
    chainId: (await hre.ethers.provider.getNetwork()).chainId.toString(),
    agentCore: agentCoreAddress,
    agentTokenId: tokenId.toString(),
    agentWallet,
    owner: deployer.address,
    deployedAt: new Date().toISOString(),
  };

  const outPath = join(deploymentsDir, `${network}.json`);
  writeFileSync(outPath, JSON.stringify(deployment, null, 2));
  console.log("Wrote deployment manifest:", outPath);

  console.log("\n--- Add to .env ---");
  console.log(`AGENT_CORE_ADDRESS=${agentCoreAddress}`);
  console.log(`AGENT_TOKEN_ID=${tokenId.toString()}`);
  console.log(`VAULT_ADDRESS=${agentWallet}`);
  console.log(`PRIVATE_KEY=<same as deployer if agent wallet is deployer>`);

  if (network === "mantleSepolia" && process.env.MANTLESCAN_API_KEY) {
    console.log("\nVerifying on Mantlescan...");
    try {
      await hre.run("verify:verify", {
        address: agentCoreAddress,
        constructorArguments: [deployer.address],
      });
      console.log("Contract verified.");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn("Verification skipped or failed:", msg);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
