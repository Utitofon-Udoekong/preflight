export type MarketState = "BULLISH" | "NEUTRAL" | "BEARISH";

export interface ClmmAction {
  action: "ADD" | "REMOVE" | "HOLD";
  tick_lower: number;
  tick_upper: number;
  amount_usd: number;
}

export interface PerpAction {
  action: "OPEN" | "CLOSE" | "HOLD";
  size_usd: number;
  leverage: number;
}

export interface StrategyDecision {
  state: MarketState;
  stateCode: bigint;
  reasoning: string;
  targetMETHWeight: number;
  targetUSDYWeight: number;
  clmmAction: ClmmAction;
  perpAction: PerpAction;
}

export function evaluateStrategy(
  vol_24: number,
  sentiment: number,
  totalAum: number
): StrategyDecision {
  let state: MarketState;
  let stateCode: bigint;
  let targetMETHWeight: number;
  let targetUSDYWeight: number;
  let clmmAction: ClmmAction;
  let perpAction: PerpAction;
  let reasoning: string;

  if (vol_24 >= 0.15 || sentiment <= -0.4) {
    state = "BEARISH";
    stateCode = 3n;
    targetMETHWeight = 2000;
    targetUSDYWeight = 8000;
    reasoning =
      "High volatility or bearish sentiment — shift to USDY, withdraw LP, open short hedge.";
    clmmAction = { action: "REMOVE", tick_lower: 0, tick_upper: 0, amount_usd: 0 };
    perpAction = {
      action: "OPEN",
      size_usd: totalAum * 0.2,
      leverage: 1.5,
    };
  } else if (sentiment >= 0.4 && vol_24 < 0.08) {
    state = "BULLISH";
    stateCode = 1n;
    targetMETHWeight = 7000;
    targetUSDYWeight = 3000;
    reasoning =
      "Bullish sentiment with low volatility — overweight mETH, add concentrated LP, close hedge.";
    clmmAction = {
      action: "ADD",
      tick_lower: -100,
      tick_upper: 100,
      amount_usd: totalAum * 0.5,
    };
    perpAction = { action: "CLOSE", size_usd: 0, leverage: 0 };
  } else {
    state = "NEUTRAL";
    stateCode = 2n;
    targetMETHWeight = 5000;
    targetUSDYWeight = 5000;
    reasoning = "Neutral regime — balanced allocation, maintain wider LP range, no hedge change.";
    clmmAction = {
      action: "HOLD",
      tick_lower: -500,
      tick_upper: 500,
      amount_usd: totalAum * 0.4,
    };
    perpAction = { action: "HOLD", size_usd: 0, leverage: 0 };
  }

  return {
    state,
    stateCode,
    reasoning,
    targetMETHWeight,
    targetUSDYWeight,
    clmmAction,
    perpAction,
  };
}

export function encodePayload(decision: StrategyDecision): bigint {
  return (
    (decision.stateCode << 32n) |
    (BigInt(decision.targetMETHWeight) << 16n) |
    BigInt(decision.targetUSDYWeight)
  );
}
