import type { PendingTx } from "./evaluate.js";
import { decodeSafeTransaction } from "./decode-tx.js";
import { getTxServiceUrl } from "./safe-tx-service.js";

interface SafeMultisigTx {
  safeTxHash: string;
  to: string;
  value: string;
  data?: string | null;
  nonce: number;
  submissionDate?: string;
  isExecuted?: boolean;
}

function mapResults(results: SafeMultisigTx[], safeAddress: string): PendingTx[] {
  return results
    .filter((tx) => !tx.isExecuted)
    .map((tx) => {
      const data = tx.data ?? "0x";
      const decoded = decodeSafeTransaction(tx.to, tx.value ?? "0", data);
      return {
        id: tx.safeTxHash,
        safeAddress,
        to: tx.to,
        value: tx.value ?? "0",
        data,
        token: decoded.token,
        amountRaw: decoded.amountRaw.toString(),
        decimals: decoded.decimals,
        amountUsd: decoded.amountUsd,
        recipient: decoded.recipient,
        description: decoded.description,
        nonce: tx.nonce,
        submissionDate: tx.submissionDate,
      };
    });
}

export async function fetchPendingSafeTxs(safeAddress: string): Promise<PendingTx[]> {
  return fetchPendingSafeTxsFromApi(safeAddress);
}

export async function fetchPendingSafeTxsFromApi(
  safeAddress: string,
  baseUrl?: string
): Promise<PendingTx[]> {
  const url = baseUrl ?? getTxServiceUrl();
  const res = await fetch(
    `${url}/v1/safes/${safeAddress}/multisig-transactions/?executed=false&ordering=-nonce`
  );
  if (!res.ok) {
    throw new Error(`Safe API ${res.status}: ${await res.text()}`);
  }
  const body = (await res.json()) as { results: SafeMultisigTx[] };
  return mapResults(body.results ?? [], safeAddress);
}
