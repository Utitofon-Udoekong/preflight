import { decodeFunctionData, formatUnits, parseAbi, type Hex } from "viem";

const transferAbi = parseAbi(["function transfer(address to, uint256 amount)"]);

export const KNOWN_TOKENS: Record<string, { symbol: string; decimals: number; stablecoin: boolean }> =
  {
    "0xde3d83d4f5a2649b24ff77b0ab160cdcb1517454": {
      symbol: "USDT",
      decimals: 6,
      stablecoin: true,
    },
  };

export interface DecodedTransfer {
  token?: string;
  symbol: string;
  recipient: string;
  amountRaw: bigint;
  decimals: number;
  amountUsd: number;
  description: string;
}

export function decodeSafeTransaction(
  to: string,
  value: string,
  data: string
): DecodedTransfer {
  const valueBn = BigInt(value || "0");
  const dataHex = (data || "0x") as Hex;

  if (dataHex.length > 10 && dataHex.startsWith("0xa9059cbb")) {
    const token = to.toLowerCase();
    const meta = KNOWN_TOKENS[token] ?? { symbol: "ERC20", decimals: 18, stablecoin: false };
    const decoded = decodeFunctionData({ abi: transferAbi, data: dataHex });
    const recipient = (decoded.args[0] as string).toLowerCase();
    const amountRaw = decoded.args[1] as bigint;
    const amount = Number(formatUnits(amountRaw, meta.decimals));
    const amountUsd = meta.stablecoin ? amount : amount;
    return {
      token,
      symbol: meta.symbol,
      recipient,
      amountRaw,
      decimals: meta.decimals,
      amountUsd,
      description: `${meta.symbol} transfer ${amount.toLocaleString()} → ${recipient.slice(0, 10)}…`,
    };
  }

  if (valueBn > 0n) {
    const recipient = to.toLowerCase();
    const amount = Number(formatUnits(valueBn, 18));
    return {
      symbol: "MNT",
      recipient,
      amountRaw: valueBn,
      decimals: 18,
      amountUsd: amount,
      description: `Native transfer ${amount.toLocaleString()} MNT → ${recipient.slice(0, 10)}…`,
    };
  }

  const recipient = to.toLowerCase();
  return {
    symbol: "CALL",
    recipient,
    amountRaw: 0n,
    decimals: 0,
    amountUsd: 0,
    description: `Contract call → ${recipient.slice(0, 10)}…`,
  };
}
