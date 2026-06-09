# Demo guide

Run the judge-ready demo on Mantle Sepolia. For project context and architecture, see [README.md](./README.md). For first-time Safe setup, see [docs/SAFE_SETUP.md](./docs/SAFE_SETUP.md).

---

## What `npm run runner:once` does

```
1. Load preflight/rules.json
2. Fetch executed Safe history → treasury baseline (median, 30d spend, 24h velocity)
3. Fetch pending txs from Safe Transaction Service
4. For each new pending tx:
     a. evaluateTx() with baseline + pending batch context
     b. If FLAG → OpenRouter explanation (0–2 API calls per cycle)
     c. Write reasoning/{hash}.json
     d. If DRY_RUN=false → logVerdict on PreflightCore
5. Write preflight_status.json + reasoning/baseline.json
```

---

## Demo flow

### 1. Prerequisites

`.env` must have: `SAFE_ADDRESS`, `PREFLIGHT_CORE_ADDRESS`, `PRIVATE_KEY`, `OPENROUTER_API_KEY`.

Optional: `USE_DEMO_BASELINE=true` if the Safe has thin transaction history (seeds from `demo/treasury_baseline.json`).

### 2. Queue transactions

```powershell
npm run propose:demo              # 5k APPROVE + 100k DENY
npm run propose:velocity-demo     # 3 extra 5k payouts (4th → FLAG)
```

Confirm they appear in [Safe app](https://app.safe.io) → Queue.

### 3. Run agent

```powershell
npm run runner:once
```

**Expected outcomes:**

| Tx | Verdict | Why |
|----|---------|-----|
| 5k USDT → whitelist (×3) | APPROVE | Under cap, whitelisted |
| 5k USDT → whitelist (4th) | **FLAG** | VELOCITY_SPIKE + AI explanation |
| 100k USDT → unknown | **DENY** | MAX_TRANSFER + unknown recipient |

### 4. Dashboard

```powershell
npm run dev
```

Open [localhost:3000](http://localhost:3000) and **connect wallet** (Mantle Sepolia).

Show:

1. **Treasury baseline** — median, 30d spend, 24h transfers
2. **Pending inbox** — DENY + FLAG badges, AI text on FLAG rows
3. **Agent activity** — last run log with triggered rules
4. **On-chain ledger** — PreflightCore verdict history from the contract

Optional on-chain proof: [PreflightCore on Mantlescan](https://explorer.sepolia.mantle.xyz/address/0x47905d494Bd1401643EF7bf090557DE0E7f57ca2).

---

## Environment reference

| Variable | Purpose |
|----------|---------|
| `SAFE_ADDRESS` | Mantle Sepolia Safe |
| `OPENROUTER_API_KEY` | FLAG explanations |
| `OPENROUTER_MODEL` | Default free model in `.env.example` |
| `SKIP_LLM` | `true` = deterministic fallback (tests) |
| `USE_DEMO_BASELINE` | Seed baseline from `demo/treasury_baseline.json` |
| `DRY_RUN` | `false` for on-chain verdicts |

**Quota:** One runner cycle ≈ 0–2 OpenRouter calls (FLAG txs only).

---

## Tests (no API)

```powershell
$env:SKIP_LLM="true"
$env:USE_FIXTURES="true"
npm test
```
