import { network } from "hardhat";
import { expect } from "chai";
import { ethers } from "ethers";

describe("PreflightCore", function () {
  async function deployFixture() {
    const connection = await network.create();
    const { ethers } = connection;
    const [owner, agent, stranger] = await ethers.getSigners();

    const PreflightCore = await ethers.getContractFactory("PreflightCore");
    const preflightCore = await PreflightCore.deploy(owner.address);
    await preflightCore.waitForDeployment();

    const tokenURI = "ipfs://preflight-agent-v1";
    await preflightCore.mintAgentNFT(owner.address, agent.address, tokenURI);

    return { preflightCore, owner, agent, stranger, connection };
  }

  describe("mintAgentNFT", function () {
    it("registers agent wallet and initial stats", async function () {
      const { preflightCore, agent } = await deployFixture();
      expect(await preflightCore.agentWallets(1)).to.equal(agent.address);
      const stats = await preflightCore.agentStats(1);
      expect(stats.reputationScore).to.equal(50n);
      expect(stats.totalVerdicts).to.equal(0n);
    });
  });

  describe("logVerdict", function () {
    it("allows agent wallet to log APPROVE", async function () {
      const { preflightCore, agent } = await deployFixture();
      const safe = "0x1234567890123456789012345678901234567890";
      const txHash = ethers.id("tx-001");
      const reasoningHash = ethers.id("reasoning-001");

      await expect(
        preflightCore
          .connect(agent)
          .logVerdict(1, safe, txHash, 0, 0, reasoningHash)
      ).to.emit(preflightCore, "VerdictLogged");

      const stats = await preflightCore.agentStats(1);
      expect(stats.totalVerdicts).to.equal(1n);
      expect(stats.approveCount).to.equal(1n);
    });

    it("reverts for unauthorized caller", async function () {
      const { preflightCore, stranger } = await deployFixture();
      await expect(
        preflightCore
          .connect(stranger)
          .logVerdict(1, stranger.address, ethers.id("x"), 0, 0, ethers.id("r"))
      ).to.be.revertedWith("PreflightCore: not authorized agent");
    });

    it("returns verdict history", async function () {
      const { preflightCore, agent } = await deployFixture();
      const safe = "0x1234567890123456789012345678901234567890";
      const h1 = ethers.id("tx-1");
      const h2 = ethers.id("tx-2");

      await preflightCore.connect(agent).logVerdict(1, safe, h1, 0, 0, ethers.id("r1"));
      await preflightCore.connect(agent).logVerdict(1, safe, h2, 1, 3, ethers.id("r2"));

      const history = await preflightCore.getVerdictHistory(1);
      expect(history.length).to.equal(2);
      expect(history[1].verdict).to.equal(1n);
      expect(history[1].ruleFlags).to.equal(3n);
    });
  });
});
