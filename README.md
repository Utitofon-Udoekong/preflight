# Preflight — Treasury checklist for DAO Safes

Pilots don't take off without a preflight check. DAO signers shouldn't approve treasury payouts without one either.

**Preflight** is an autonomous agent that watches a DAO's **Gnosis Safe** on Mantle Sepolia. When transactions sit in the Safe queue waiting for human signers, Preflight reads them, evaluates them against **published rules** and **treasury spending history**, assigns a verdict (**APPROVE**, **DENY**, or **FLAG**), explains suspicious cases in plain English, and logs every decision **on-chain**.

**What it is not:** Preflight does not block or co-sign Safe transactions yet. It is an **advisory copilot** — signers see verdicts before they approve.

---

## The problem

DAO treasuries live in multisig Safes. Every payout needs human approval. That does not scale, and one bad signature can drain the vault.

Static whitelists help but miss patterns — for example, **four identical payroll runs in one day** to a whitelisted address. Each transfer passes the whitelist individually; together they are a velocity drain.

Preflight adds a second layer: **treasury memory** (median spend, 30-day totals, 24-hour velocity) on top of auditable static rules.

---

## How it works

```
Safe pending queue (live API)
        ↓
Static rules (preflight/rules.json)  +  Treasury baseline (executed history)
        ↓
Verdict: APPROVE | DENY | FLAG
        ↓
FLAG → AI explanation (OpenRouter)     All verdicts → PreflightCore on Mantle
```

| Verdict | Meaning |
|---------|---------|
| **APPROVE** | Passes all rules, normal spending pattern |
| **DENY** | Clear rule violation — do not sign |
| **FLAG** | Passes caps/whitelist but behavior is unusual — human should review |

---

## Demo deployment (Mantle Sepolia)

| Resource | Link |
|----------|------|
| Safe (transaction queue) | [`0xd308…7052`](https://app.safe.io/home?safe=mntsep:0xd308e370B5fBcF8935A31A425060b3168d267052) |
| PreflightCore contract | [`0x4790…7ca2`](https://explorer.sepolia.mantle.xyz/address/0x47905d494Bd1401643EF7bf090557DE0E7f57ca2) |
| Agent wallet | `0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA` |
| Dashboard | `npm run dev` → [localhost:3000](http://localhost:3000) (connect wallet on Mantle Sepolia) |

**Demo scenario** (after running the agent):

| Transaction | Verdict | Why |
|-------------|---------|-----|
| 5k USDT → whitelisted wallet (×3) | APPROVE | Under cap, whitelisted |
| 5k USDT → whitelisted wallet (4th) | FLAG | Velocity spike — too many payouts in 24h |
| 100k USDT → unknown address | DENY | Over cap + not whitelisted |

Cross-check: Safe app queue → dashboard **Pending inbox** → Mantlescan **PreflightCore** transactions.

---

## Quick start (reproduce the demo)

```powershell
npm install --legacy-peer-deps
cp .env.example .env          # fill in SAFE_ADDRESS, PRIVATE_KEY, PREFLIGHT_CORE_ADDRESS, OPENROUTER_API_KEY
npm run propose:demo            # queue 5k APPROVE + 100k DENY
npm run propose:velocity-demo   # queue 3 more 5k (4th → FLAG)
npm run runner:once             # evaluate + log verdicts on-chain
npm run dev                     # dashboard
```

Connect your wallet on the dashboard to see treasury baseline, pending inbox, and agent activity.

→ Step-by-step demo guide: [DEMO.md](./DEMO.md)  
→ First-time Safe setup: [docs/SAFE_SETUP.md](./docs/SAFE_SETUP.md)  
→ Video narration script: [script.md](./script.md)

---

## Architecture

| Layer | What |
|-------|------|
| **Safe Transaction Service** | Live pending + executed history for the DAO Safe |
| **Rule engine** (`scripts/lib/evaluate.ts`) | Deterministic checks from `preflight/rules.json` |
| **Treasury baseline** (`scripts/lib/treasury-baseline.ts`) | Median transfer, 30d spend, 24h velocity from history |
| **LLM** (`scripts/lib/llm-reason.ts`) | Plain-English FLAG explanations via OpenRouter (optional) |
| **PreflightCore** (`contracts/PreflightCore.sol`) | On-chain verdict ledger on Mantle Sepolia |
| **Dashboard** (`app/`, `components/`) | Treasury baseline, pending inbox, agent log, on-chain ledger |

Rules are public and auditable in [`preflight/rules.json`](./preflight/rules.json). Preflight does not invent rules — it enforces what the DAO published.

---

## Environment

Copy `.env.example` to `.env`. Minimum for a live demo:

| Variable | Purpose |
|----------|---------|
| `SAFE_ADDRESS` | Your Gnosis Safe on Mantle Sepolia |
| `PREFLIGHT_CORE_ADDRESS` | Deployed PreflightCore contract |
| `PRIVATE_KEY` | Safe owner key (propose scripts) + agent key (on-chain logging) |
| `OPENROUTER_API_KEY` | FLAG explanations (set `SKIP_LLM=true` to disable) |
| `DRY_RUN` | `false` to write verdicts on-chain |
| `NEXT_PUBLIC_*` | RPC, PreflightCore address, explorer URL for dashboard |

Default Safe API: `https://api.safe.global/tx-service/mnt-sep/api` (override with `SAFE_TX_SERVICE_URL`).

---

## Tests

```powershell
$env:SKIP_LLM="true"
$env:USE_FIXTURES="true"
npm test
```

---

## License

ISC
