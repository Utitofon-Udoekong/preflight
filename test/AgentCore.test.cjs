const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AgentCore", function () {
  let agentCore;
  let owner;
  let agent;
  let reporter;
  let stranger;

  const tokenURI = "ipfs://aegis-agent-card";

  beforeEach(async function () {
    [owner, agent, reporter, stranger] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("AgentCore");
    agentCore = await Factory.deploy(owner.address);
    await agentCore.waitForDeployment();
    await agentCore.mintAgentNFT(owner.address, agent.address, tokenURI);
  });

  describe("mintAgentNFT", function () {
    it("sets baseline stats and wallet mapping", async function () {
      const stats = await agentCore.agentStats(1);
      expect(stats.reputationScore).to.equal(50);
      expect(stats.totalTrades).to.equal(0);
      expect(await agentCore.agentWallets(1)).to.equal(agent.address);
      expect(await agentCore.walletToTokenId(agent.address)).to.equal(1);
    });

    it("reverts when agent wallet is zero", async function () {
      await expect(
        agentCore.mintAgentNFT(owner.address, ethers.ZeroAddress, tokenURI)
      ).to.be.revertedWith("AgentCore: invalid agent wallet");
    });
  });

  describe("logDecision", function () {
    it("allows authorized agent wallet", async function () {
      const actionHash = ethers.id("test-decision");
      const payload = (2n << 32n) | (5000n << 16n) | 5000n;
      await expect(agentCore.connect(agent).logDecision(1, actionHash, payload)).to.emit(
        agentCore,
        "DecisionLogged"
      );
      expect(await agentCore.getDecisionHistoryLength(1)).to.equal(1);
      const stats = await agentCore.agentStats(1);
      expect(stats.totalTrades).to.equal(1);
    });

    it("reverts for unauthorized caller", async function () {
      const actionHash = ethers.id("test-decision");
      const payload = (2n << 32n) | (5000n << 16n) | 5000n;
      await expect(
        agentCore.connect(stranger).logDecision(1, actionHash, payload)
      ).to.be.revertedWith("AgentCore: caller is not authorized agent wallet");
    });
  });

  describe("triggerExecutionHook", function () {
    it("logs decision and emits execution hook", async function () {
      const actionHash = ethers.id("hook-decision");
      const payload = (1n << 32n) | (7000n << 16n) | 3000n;
      const payloadData = ethers.AbiCoder.defaultAbiCoder().encode(
        ["string", "string", "uint256"],
        ["ADD", "CLOSE", 0]
      );
      await expect(
        agentCore
          .connect(agent)
          .triggerExecutionHook(1, "byreal-agent-skills", actionHash, payload, payloadData)
      ).to.emit(agentCore, "ExecutionHookTriggered");
      expect(await agentCore.getDecisionHistoryLength(1)).to.equal(1);
    });
  });

  describe("updateStats", function () {
    beforeEach(async function () {
      await agentCore.addReporter(reporter.address);
    });

    it("updates AUM and reputation within bounds", async function () {
      await agentCore.connect(reporter).updateStats(1, 150_000, 500, 10, true);
      const stats = await agentCore.agentStats(1);
      expect(stats.totalAUM).to.equal(150_000);
      expect(stats.lifetimeYieldUSD).to.equal(500);
      expect(stats.reputationScore).to.equal(60);
    });

    it("clamps reputation at 100", async function () {
      await agentCore.connect(reporter).updateStats(1, 0, 0, 60, true);
      const stats = await agentCore.agentStats(1);
      expect(stats.reputationScore).to.equal(100);
    });

    it("clamps reputation at 1", async function () {
      await agentCore.connect(reporter).updateStats(1, 0, 0, 60, false);
      const stats = await agentCore.agentStats(1);
      expect(stats.reputationScore).to.equal(1);
    });

    it("reverts for non-reporter", async function () {
      await expect(
        agentCore.connect(stranger).updateStats(1, 0, 0, 5, true)
      ).to.be.revertedWith("AgentCore: caller is not authorized reporter");
    });
  });

  describe("decision history views", function () {
    it("returns ordered history", async function () {
      const h1 = ethers.id("d1");
      const h2 = ethers.id("d2");
      await agentCore.connect(agent).logDecision(1, h1, 100);
      await agentCore.connect(agent).logDecision(1, h2, 200);

      const history = await agentCore.getDecisionHistory(1);
      expect(history.length).to.equal(2);
      expect(history[0].actionHash).to.equal(h1);
      expect(history[1].actionHash).to.equal(h2);

      const latest = await agentCore.getLatestDecision(1);
      expect(latest.actionHash).to.equal(h2);
    });

    it("reverts getLatestDecision when empty", async function () {
      const Factory = await ethers.getContractFactory("AgentCore");
      const fresh = await Factory.deploy(owner.address);
      await fresh.waitForDeployment();
      await fresh.mintAgentNFT(owner.address, agent.address, tokenURI);
      await expect(fresh.getLatestDecision(1)).to.be.revertedWith(
        "AgentCore: no decisions logged"
      );
    });
  });
});
