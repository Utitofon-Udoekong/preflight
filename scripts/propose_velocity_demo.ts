import * as dotenv from "dotenv";
import Safe from "@safe-global/protocol-kit";
import { OperationType, type MetaTransactionData } from "@safe-global/types-kit";
import { encodeFunctionData, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { getNextSafeNonce, proposeTransactionViaRest } from "./lib/safe-tx-service.js";

dotenv.config();

const USDT = "0xde3d83d4F5A2649B24FF77B0AB160cdCB1517454";
const WHITELISTED = "0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA";
const transferAbi = parseAbi(["function transfer(address to, uint256 amount)"]);

async function proposeOne(
  protocolKit: Safe,
  safeAddress: string,
  senderAddress: string,
  txData: MetaTransactionData,
  label: string,
  nonce: number
) {
  const safeTransaction = await protocolKit.createTransaction({
    transactions: [txData],
    options: { nonce },
  });
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction);
  const signature = await protocolKit.signHash(safeTxHash);

  await proposeTransactionViaRest({
    safeAddress,
    safeTxHash,
    senderAddress,
    senderSignature: signature.data,
    safeTransactionData: safeTransaction.data as Record<string, unknown>,
  });

  console.log(`${label}: ${safeTxHash}`);
}

async function main() {
  const safeAddress = process.env.SAFE_ADDRESS;
  const pk = process.env.PRIVATE_KEY;
  const rpc = process.env.RPC_URL ?? "https://rpc.sepolia.mantle.xyz";
  const velocityOnly = process.argv.includes("--only");

  if (!safeAddress || !pk) {
    console.error("SAFE_ADDRESS and PRIVATE_KEY required");
    process.exit(1);
  }

  const account = privateKeyToAccount(pk as `0x${string}`);
  const protocolKit = await Safe.init({ provider: rpc, signer: pk, safeAddress });

  const payoutData = encodeFunctionData({
    abi: transferAbi,
    functionName: "transfer",
    args: [WHITELISTED, 5_000_000_000n],
  });

  const payoutTx: MetaTransactionData = {
    to: USDT,
    value: "0",
    data: payoutData,
    operation: OperationType.Call,
  };

  const count = velocityOnly ? 4 : 3;
  let nonce = await getNextSafeNonce(safeAddress);
  console.log(
    `Proposing ${count} extra 5k USDT payouts (velocity demo) to ${safeAddress} (from nonce ${nonce})`
  );

  for (let i = 1; i <= count; i++) {
    await proposeOne(
      protocolKit,
      safeAddress,
      account.address,
      payoutTx,
      `Velocity payout ${i}/${count} (5k USDT → whitelist, nonce ${nonce})`,
      nonce++
    );
  }

  console.log("Done. Run npm run runner:once — 4th payout in queue should FLAG (VELOCITY_SPIKE)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
