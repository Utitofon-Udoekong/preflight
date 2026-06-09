export const DEFAULT_TX_SERVICE_URL =
  "https://api.safe.global/tx-service/mnt-sep/api";

export function getTxServiceUrl(): string {
  return process.env.SAFE_TX_SERVICE_URL ?? DEFAULT_TX_SERVICE_URL;
}

/** Next unused Safe nonce (on-chain nonce vs highest pending + 1). */
export async function getNextSafeNonce(safeAddress: string): Promise<number> {
  const baseUrl = getTxServiceUrl();

  const safeRes = await fetch(`${baseUrl}/v1/safes/${safeAddress}/`);
  if (!safeRes.ok) {
    throw new Error(`Safe API ${safeRes.status}: ${await safeRes.text()}`);
  }
  const safeInfo = (await safeRes.json()) as { nonce?: number };
  const onChainNonce = Number(safeInfo.nonce ?? 0);

  const pendingRes = await fetch(
    `${baseUrl}/v1/safes/${safeAddress}/multisig-transactions/?executed=false&ordering=-nonce&limit=50`
  );
  if (!pendingRes.ok) {
    throw new Error(`Safe API ${pendingRes.status}: ${await pendingRes.text()}`);
  }
  const pending = (await pendingRes.json()) as { results?: { nonce: number }[] };
  const pendingNonces = (pending.results ?? []).map((t) => t.nonce);
  const maxPending = pendingNonces.length > 0 ? Math.max(...pendingNonces) : -1;

  return Math.max(onChainNonce, maxPending + 1);
}

interface ProposePayload {
  safeAddress: string;
  safeTxHash: string;
  senderAddress: string;
  senderSignature: string;
  safeTransactionData: Record<string, unknown>;
  origin?: string;
}

export async function proposeTransactionViaRest({
  safeAddress,
  safeTxHash,
  senderAddress,
  senderSignature,
  safeTransactionData,
  origin = "preflight-demo",
}: ProposePayload): Promise<void> {
  const baseUrl = getTxServiceUrl();
  const res = await fetch(`${baseUrl}/v1/safes/${safeAddress}/multisig-transactions/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...safeTransactionData,
      contractTransactionHash: safeTxHash,
      sender: senderAddress,
      signature: senderSignature,
      origin,
    }),
  });
  if (!res.ok) {
    throw new Error(`Safe API ${res.status}: ${await res.text()}`);
  }
}
