# Preflight — Judge Demo Script (~2 min)

Read aloud at a natural pace. **Hard cap: 2 minutes.** Point at the screen as you go — don't rush the dashboard section.

---

## Before you record (off camera)

```powershell
npm run propose:demo
npm run propose:velocity-demo
npm run runner:once
npm run dev
```

Set `USE_DEMO_BASELINE=true` in `.env` if treasury baseline shows zeros.

Connect wallet on the dashboard (Mantle Sepolia) before you hit record. No terminal on camera.

**Tabs ready:** Dashboard → Safe app queue → Mantlescan PreflightCore (optional quick flash).

---

## Full script (read this)

### 0:00–0:20 — Intro

**Show:** Your face, or title card: **Preflight — Treasury checklist for DAO Safes**

**Say:**

> "Hello judges. I'm [your name], and today I'm presenting **Preflight** — a treasury preflight checklist for DAO Gnosis Safes on Mantle.
>
> Pilots don't take off without checking the plane. DAO signers shouldn't approve payouts without checking the queue either. Preflight reads your Safe's pending transactions, runs them through published rules and spending history, and gives every payout a verdict: **APPROVE**, **DENY**, or **FLAG** — all logged on-chain."

---

### 0:20–0:40 — The problem

**Show:** Safe app → transaction queue (or dashboard intro line)

**Say:**

> "DAO treasuries live in multisigs. Every payout needs human approval — and one tired signer can drain the vault. Whitelists help, but they miss patterns. What if someone queues **four identical payroll runs in one day** to a whitelisted address? Each one looks fine alone. Together, that's a velocity drain. Preflight catches that."

---

### 0:40–1:35 — Live demo (dashboard)

**Show:** Dashboard (wallet connected) → **Pending Safe inbox**

**Say:**

> "This is our live Safe on Mantle Sepolia — real pending transactions from the Safe API, not mock data.
>
> These three five-K payrolls — **APPROVE**. Whitelisted, under the cap.
>
> This fourth five-K — **FLAG**. Still whitelisted, still under the cap — but four payouts to the same address in twenty-four hours. That's a velocity spike. Preflight pauses and explains why in plain English.
>
> This hundred-K transfer to an unknown address — **DENY**. Over the fifty-K cap and not on the whitelist. That's the drain Preflight stops before anyone signs.
>
> Rules are public in `preflight/rules.json` — caps, whitelists, velocity limits. The agent doesn't invent policy; it enforces what the DAO published. AI only writes the FLAG explanations."

**Optional 5 sec:** scroll **Agent activity** or **On-chain ledger** — "Every verdict is on Mantle, not a local file."

---

### 1:35–1:50 — On-chain proof (optional, skip if tight)

**Show:** [PreflightCore on Mantlescan](https://explorer.sepolia.mantle.xyz/address/0x47905d494Bd1401643EF7bf090557DE0E7f57ca2)

**Say:**

> "Each verdict is a real transaction on Mantle Sepolia — APPROVE, DENY, or FLAG, with an ERC-8004 agent identity behind it."

---

### 1:50–2:00 — Close

**Show:** Dashboard or title card

**Say:**

> "Preflight is advisory today — signers see verdicts before they approve. Next step: Safe module co-signing. Thank you — repo and live addresses are in the README."

---

## Timing cheat sheet

| Beat | Duration |
|------|----------|
| Intro ("Hello judges…") | 0:20 |
| Problem | 0:20 |
| Dashboard demo | 0:55 |
| On-chain proof (optional) | 0:15 |
| Close | 0:10 |
| **Total** | **~2:00** |

**Running long?** Cut Mantlescan. **Running short?** Add treasury baseline: "Preflight remembers median spend and thirty-day totals before judging new payouts."

---

## Know these cold

| Verdict | Demo example |
|---------|--------------|
| **APPROVE** | 5k USDT payroll (1st–3rd) |
| **FLAG** | 4th 5k payroll in 24h — velocity spike |
| **DENY** | 100k USDT to unknown address |

**One-liner:** DENY = breaks the rules. FLAG = rules pass, but behavior changed.

---

## Demo addresses

| What | Address |
|------|---------|
| Safe | `0xd308e370B5fBcF8935A31A425060b3168d267052` |
| PreflightCore | `0x47905d494Bd1401643EF7bf090557DE0E7f57ca2` |

---

## If judges ask follow-ups

**"Does it block txs?"** — Not yet. Advisory copilot. Co-signing is next.

**"Is the data real?"** — Yes. Same queue as the Safe app, same API.

**"Where's the AI?"** — Rules are deterministic. AI explains FLAGs only.
