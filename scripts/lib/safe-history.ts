import { decodeSafeTransaction } from "./decode-tx.js";
import { getTxServiceUrl } from "./safe-tx-service.js";

export interface HistoricalTransfer {
  recipient: string;
  amountUsd: number;
  executedAt: string;
  safeTxHash: string;
}

interface SafeMultisigTx {
  safeTxHash: string;
  to: string;
  value: string;
  data?: string | null;
  executionDate?: string | null;
  isExecuted?: boolean;
}

export async function fetchExecutedSafeTxs(
  safeAddress: string,
  limit = 100
): Promise<HistoricalTransfer[]> {
  const baseUrl = getTxServiceUrl();
  const res = await fetch(
    `${baseUrl}/v1/safes/${safeAddress}/multisig-transactions/?executed=true&ordering=-execution_date&limit=${limit}`
  );
  if (!res.ok) {
    throw new Error(`Safe history API ${res.status}: ${await res.text()}`);
  }
  const body = (await res.json()) as { results: SafeMultisigTx[] };
  return (body.results ?? [])
    .filter((tx) => tx.isExecuted && tx.executionDate)
    .map((tx) => {
      const data = tx.data ?? "0x";
      const decoded = decodeSafeTransaction(tx.to, tx.value ?? "0", data);
      return {
        recipient: decoded.recipient,
        amountUsd: decoded.amountUsd,
        executedAt: tx.executionDate!,
        safeTxHash: tx.safeTxHash,
      };
    });
}
