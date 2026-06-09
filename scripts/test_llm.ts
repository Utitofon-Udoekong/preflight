import * as dotenv from "dotenv";
import { explainFlag } from "./lib/llm-reason.js";
import { buildBaselineFromHistory } from "./lib/treasury-baseline.js";

dotenv.config();

const baseline = buildBaselineFromHistory(
  [
    {
      recipient: "0xfbbd9a17c24198835befe5011446dbf750b8c0ba",
      amountUsd: 5000,
      executedAt: new Date().toISOString(),
      safeTxHash: "0x" + "1".repeat(64),
    },
  ],
  "demo"
);

const tx = {
  id: "0x" + "f".repeat(64),
  safeAddress: "0xd308e370B5fBcF8935A31A425060b3168d267052",
  to: "0xde3d83d4F5A2649B24FF77B0AB160cdCB1517454",
  value: "0",
  data: "0x",
  amountUsd: 5000,
  recipient: "0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA",
  description: "USDT transfer 5,000 → whitelist (4th today)",
};

explainFlag(tx, ["VELOCITY_SPIKE"], baseline).then((r) => {
  console.log("model:", r.model);
  console.log("explanation:", r.explanation);
});
