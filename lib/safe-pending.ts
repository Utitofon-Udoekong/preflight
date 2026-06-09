import { decodeFunctionData, formatUnits, parseAbi, type Hex } from "viem";

const transferAbi = parseAbi(["function transfer(address to, uint256 amount)"]);

const KNOWN_TOKENS: Record<string, { symbol: string; decimals: number; stablecoin: boolean }> = {
  "0xde3d83d4f5a2649b24ff77b0ab160cdcb1517454": {
    symbol: "USDT",
    decimals: 6,
    stablecoin: true,
  },
};

export interface PendingTxView {
  id: string;
  safeAddress: string;
  to: string;
  description: string;
  amountUsd: number;
  recipient?: string;
  nonce?: number;
  submissionDate?: string;
}

interface SafeMultisigTx {
  safeTxHash: string;
  to: string;
  value: string;
  data?: string | null;
  nonce: number;
  submissionDate?: string;
  isExecuted?: boolean;
}

function decodeTx(to: string, value: string, data: string) {
  const valueBn = BigInt(value || "0");
  const dataHex = (data || "0x") as Hex;

  if (dataHex.length > 10 && dataHex.startsWith("0xa9059cbb")) {
    const token = to.toLowerCase();
    const meta = KNOWN_TOKENS[token] ?? { symbol: "ERC20", decimals: 18, stablecoin: false };
    const decoded = decodeFunctionData({ abi: transferAbi, data: dataHex });
    const recipient = (decoded.args[0] as string).toLowerCase();
    const amountRaw = decoded.args[1] as bigint;
    const amount = Number(formatUnits(amountRaw, meta.decimals));
    return {
      recipient,
      amountUsd: meta.stablecoin ? amount : amount,
      description: `${meta.symbol} transfer ${amount.toLocaleString()} → ${recipient.slice(0, 10)}…`,
    };
  }

  if (valueBn > BigInt(0)) {
    const recipient = to.toLowerCase();
    const amount = Number(formatUnits(valueBn, 18));
    return {
      recipient,
      amountUsd: amount,
      description: `Native transfer ${amount.toLocaleString()} MNT → ${recipient.slice(0, 10)}…`,
    };
  }

  return {
    recipient: to.toLowerCase(),
    amountUsd: 0,
    description: `Contract call → ${to.slice(0, 10)}…`,
  };
}

export async function fetchSafePending(safeAddress: string): Promise<PendingTxView[]> {
  const baseUrl =
    process.env.SAFE_TX_SERVICE_URL ??
    "https://api.safe.global/tx-service/mnt-sep/api";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  const res = await fetch(
    `${baseUrl}/v1/safes/${safeAddress}/multisig-transactions/?executed=false&ordering=-nonce`,
    { signal: controller.signal, cache: "no-store" }
  ).finally(() => clearTimeout(timeout));
  if (!res.ok) {
    throw new Error(`Safe API ${res.status}`);
  }
  const body = (await res.json()) as { results: SafeMultisigTx[] };
  return (body.results ?? [])
    .filter((tx) => !tx.isExecuted)
    .map((tx) => {
      const data = tx.data ?? "0x";
      const decoded = decodeTx(tx.to, tx.value ?? "0", data);
      return {
        id: tx.safeTxHash,
        safeAddress,
        to: tx.to,
        description: decoded.description,
        amountUsd: decoded.amountUsd,
        recipient: decoded.recipient,
        nonce: tx.nonce,
        submissionDate: tx.submissionDate,
      };
    });
}
