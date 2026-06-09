import { readFileSync } from "fs";
import { join } from "path";
import { assert } from "chai";
import {
  evaluateTx,
  loadPreflightRules,
  RULE_BIT,
  type PendingTx,
} from "../scripts/lib/evaluate.js";
import { buildBaselineFromHistory } from "../scripts/lib/treasury-baseline.js";

const EMPTY_BASELINE = buildBaselineFromHistory([], "live");

describe("evaluate", () => {
  const rules = loadPreflightRules();
  const fixtures = JSON.parse(
    readFileSync(join(process.cwd(), "test", "fixtures", "pending_txs.json"), "utf-8")
  ) as PendingTx[];

  it("approves whitelisted small transfer", () => {
    const result = evaluateTx(fixtures[0], rules, { baseline: EMPTY_BASELINE });
    assert.equal(result.verdict, "APPROVE");
  });

  it("denies unknown recipient over cap", () => {
    const result = evaluateTx(fixtures[1], rules, { baseline: EMPTY_BASELINE });
    assert.equal(result.verdict, "DENY");
    assert.include(result.triggeredRules, "MAX_TRANSFER");
    assert.include(result.triggeredRules, "RECIPIENT_WHITELIST");
  });

  it("approves whitelisted token contract transfer", () => {
    const result = evaluateTx(fixtures[2], rules, { baseline: EMPTY_BASELINE });
    assert.equal(result.verdict, "APPROVE");
  });

  it("uses safeTxHash as txHash when id is bytes32", () => {
    const result = evaluateTx(fixtures[0], rules, { baseline: EMPTY_BASELINE });
    assert.equal(result.txHash, fixtures[0].id);
  });

  it("flags velocity spike on 4th payout in pending batch", () => {
    const recipient = "0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA";
    const makeTx = (nonce: number, id: string): PendingTx => ({
      id,
      safeAddress: "0xd308e370B5fBcF8935A31A425060b3168d267052",
      to: "0xde3d83d4F5A2649B24FF77B0AB160cdCB1517454",
      value: "0",
      data: "0x",
      amountUsd: 5000,
      recipient,
      description: `USDT transfer 5,000 → whitelist nonce ${nonce}`,
      nonce,
    });

    const batch = [makeTx(1, "0x" + "1".repeat(64)), makeTx(2, "0x" + "2".repeat(64)), makeTx(3, "0x" + "3".repeat(64)), makeTx(4, "0x" + "4".repeat(64))];
    const baseline = buildBaselineFromHistory([], "live");
    const prior: PendingTx[] = [];

    for (let i = 0; i < 3; i++) {
      const r = evaluateTx(batch[i], rules, { baseline, allPending: batch, priorInCycle: prior });
      assert.equal(r.verdict, "APPROVE", `tx ${i + 1} should approve`);
      prior.push(batch[i]);
    }

    const fourth = evaluateTx(batch[3], rules, {
      baseline,
      allPending: batch,
      priorInCycle: prior,
    });
    assert.equal(fourth.verdict, "FLAG");
    assert.include(fourth.triggeredRules, "VELOCITY_SPIKE");
    assert.isTrue((fourth.ruleFlags & RULE_BIT.VELOCITY_SPIKE) !== 0);
  });

  it("denies when monthly cap would be exceeded", () => {
    const baseline = buildBaselineFromHistory([], "live");
    baseline.monthlySpendUsd = 199000;

    const tx: PendingTx = {
      ...fixtures[0],
      amountUsd: 5000,
    };

    const result = evaluateTx(tx, rules, { baseline });
    assert.equal(result.verdict, "DENY");
    assert.include(result.triggeredRules, "MONTHLY_CAP");
  });

  it("flags anomaly when amount exceeds median multiplier", () => {
    const baseline = buildBaselineFromHistory(
      [
        {
          recipient: "0xfbbd9a17c24198835befe5011446dbf750b8c0ba",
          amountUsd: 4000,
          executedAt: new Date().toISOString(),
          safeTxHash: "0x" + "a".repeat(64),
        },
        {
          recipient: "0xfbbd9a17c24198835befe5011446dbf750b8c0ba",
          amountUsd: 6000,
          executedAt: new Date().toISOString(),
          safeTxHash: "0x" + "b".repeat(64),
        },
        {
          recipient: "0xfbbd9a17c24198835befe5011446dbf750b8c0ba",
          amountUsd: 5000,
          executedAt: new Date().toISOString(),
          safeTxHash: "0x" + "c".repeat(64),
        },
      ],
      "live"
    );

    const tx: PendingTx = {
      ...fixtures[0],
      amountUsd: 30000,
      recipient: "0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA",
    };

    const result = evaluateTx(tx, rules, { baseline });
    assert.equal(result.verdict, "FLAG");
    assert.include(result.triggeredRules, "ANOMALY_AMOUNT");
  });
});
