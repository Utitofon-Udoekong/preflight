# Safe setup (first time)

Configure a Gnosis Safe on Mantle Sepolia so Preflight can read its queue and evaluate transactions. Once set up, follow [DEMO.md](../DEMO.md) to run the demo.

---

## 1. Create a Safe

1. Open [app.safe.io](https://app.safe.io) and connect your wallet.
2. Create a new Safe on **Mantle Sepolia** (chain ID `5003`).
3. Use **1-of-1** (solo demo) or add the agent wallet as an owner:
   - Agent wallet: `0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA`
4. Copy the deployed Safe address.

---

## 2. Fund wallets

- **Safe:** testnet MNT (for eventual execution; not required for Preflight evaluation — only queued txs matter).
- **Agent wallet:** MNT for `logVerdict` gas when `DRY_RUN=false`.
- **Owner key:** MNT for `propose:demo` transactions.

Optional: hold USDT on Mantle Sepolia (`0xDe3D83D4F5A2649B24ff77B0aB160cdCb1517454`) if using the demo propose scripts.

---

## 3. Configure `.env`

Copy `.env.example` to `.env` in the repo root:

```env
SAFE_ADDRESS=0xYourSafeAddress
RPC_URL=https://rpc.sepolia.mantle.xyz
PREFLIGHT_CORE_ADDRESS=0x47905d494Bd1401643EF7bf090557DE0E7f57ca2
PRIVATE_KEY=0x...              # Safe owner key (propose scripts) / agent key (logging)
AGENT_TOKEN_ID=1
DRY_RUN=false
USE_FIXTURES=false

NEXT_PUBLIC_RPC_URL=https://rpc.sepolia.mantle.xyz
NEXT_PUBLIC_PREFLIGHT_CORE_ADDRESS=0x47905d494Bd1401643EF7bf090557DE0E7f57ca2
NEXT_PUBLIC_EXPLORER_URL=https://explorer.sepolia.mantle.xyz
```

Safe Transaction Service (default, usually no override needed):

```env
SAFE_TX_SERVICE_URL=https://api.safe.global/tx-service/mnt-sep/api
```

Restart `npm run dev` after changing env vars.

---

## 4. Update preflight rules

Edit `preflight/rules.json` with addresses you control:

```json
{
  "allowedRecipients": ["0xfBBd9a17c24198835bEfE5011446DBF750B8C0bA"],
  "allowedContracts": ["0xDe3D83D4F5A2649B24ff77B0aB160cdCb1517454"]
}
```

`allowedRecipients` — wallets that may receive payouts.  
`allowedContracts` — token contracts the Safe may interact with (USDT for demo).

---

## 5. Verify the connection

```powershell
npm run propose:demo
```

Two transactions should appear in Safe UI → **Transactions** → Queue, and in the dashboard **Pending Safe inbox** (after `npm run dev` + wallet connect).

Then run the agent:

```powershell
npm run runner:once
```

Refresh the dashboard for **Agent activity** and **On-chain verdict ledger**.

---

## Local tests only

For unit tests without a live Safe:

```env
USE_FIXTURES=true
SKIP_LLM=true
```

Fixtures live in `test/fixtures/pending_txs.json`.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Dashboard inbox empty | Check `SAFE_ADDRESS` in `.env`; restart `npm run dev` |
| Runner exits: SAFE_ADDRESS required | Set `SAFE_ADDRESS` or `USE_FIXTURES=true` for tests |
| `propose:demo` fails "not an owner" | Use a private key that is a Safe owner |
| Safe API errors on dashboard | Confirm `SAFE_TX_SERVICE_URL` uses `api.safe.global/tx-service/mnt-sep/api` |
| Thin history, no velocity FLAG | Set `USE_DEMO_BASELINE=true` or run more executed txs first |
