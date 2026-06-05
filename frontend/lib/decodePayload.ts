export function decodePayload(payload: bigint) {
  const stateCode = Number((payload >> 32n) & 0xffn);
  const targetMETHWeight = Number((payload >> 16n) & 0xffffn) / 100;
  const targetUSDYWeight = Number(payload & 0xffffn) / 100;
  const state =
    stateCode === 1 ? "BULLISH" : stateCode === 3 ? "BEARISH" : "NEUTRAL";
  return { state, targetMETHWeight, targetUSDYWeight };
}
