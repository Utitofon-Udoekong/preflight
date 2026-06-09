import * as dotenv from "dotenv";
import Safe from "@safe-global/protocol-kit";
import { OperationType, type MetaTransactionData } from "@safe-global/types-kit";
import { encodeFunctionData, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { getNextSafeNonce, proposeTransactionViaRest } from "./lib/safe-tx-service.js";

dotenv.config();

const USDT = "0xde3d83d4F5A2649B24FF77B0AB160cdCB1517454";
const WHITELISTED = "0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA";
const UNKNOWN = "0xdeaddeaddeaddeaddeaddeaddeaddeaddead0001";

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

  if (!safeAddress) {
    console.error("SAFE_ADDRESS is required. See docs/SAFE_SETUP.md");
    process.exit(1);
  }
  if (!pk) {
    console.error("PRIVATE_KEY is required (must be a Safe owner)");
    process.exit(1);
  }

  const account = privateKeyToAccount(pk as `0x${string}`);

  const protocolKit = await Safe.init({
    provider: rpc,
    signer: pk,
    safeAddress,
  });

  const approveData = encodeFunctionData({
    abi: transferAbi,
    functionName: "transfer",
    args: [WHITELISTED, 5_000_000_000n],
  });

  const denyData = encodeFunctionData({
    abi: transferAbi,
    functionName: "transfer",
    args: [UNKNOWN, 100_000_000_000n],
  });

  const approveTx: MetaTransactionData = {
    to: USDT,
    value: "0",
    data: approveData,
    operation: OperationType.Call,
  };

  const denyTx: MetaTransactionData = {
    to: USDT,
    value: "0",
    data: denyData,
    operation: OperationType.Call,
  };

  let nonce = await getNextSafeNonce(safeAddress);
  console.log(`Proposing demo txs to Safe ${safeAddress} as ${account.address} (from nonce ${nonce})`);

  await proposeOne(
    protocolKit,
    safeAddress,
    account.address,
    approveTx,
    `APPROVE case (5k USDT → whitelist, nonce ${nonce})`,
    nonce++
  );
  await proposeOne(
    protocolKit,
    safeAddress,
    account.address,
    denyTx,
    `DENY case (100k USDT → unknown, nonce ${nonce})`,
    nonce
  );

  console.log("Done. Check Safe UI or run npm run runner:once");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
