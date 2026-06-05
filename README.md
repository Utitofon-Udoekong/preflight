# Aegis — Autonomous mETH–USDY Yield Optimizer

**Mantle Turing Test Hackathon 2026** · AI & RWA Track

An autonomous portfolio agent that rebalances between Mantle **mETH** and **USDY**, routes actions through **Byreal** CLMM / Perps tooling, and logs every decision on-chain via **ERC-8004** identity and a transparent benchmark ledger (`AgentCore`).

## Live demo

| Resource | URL |
|----------|-----|
| **Dashboard** | `cd frontend && npx vercel login && npx vercel --prod` — or import repo in Vercel UI with root `frontend` ([guide](#deploy-dashboard-vercel)) |
| **Contract** | After `npm run deploy:sepolia` — [Mantle Sepolia Explorer](https://explorer.sepolia.mantle.xyz) |

> Replace this table with your production Vercel URL and verified contract address after deploy.

## Architecture

```
Perception (Pyth, balances, sentiment/vol)
    → Reasoning (LLM + rule guardrails)
    → Action (Byreal Skills / Perps CLI)
    → On-chain (AgentCore.triggerExecutionHook)
    → Dashboard (Next.js reads chain + agent_status.json)
```

See [blueprints/agent_specs.md](blueprints/agent_specs.md) for the full specification.

## Repository layout

| Path | Purpose |
|------|---------|
| [contracts/AgentCore.sol](contracts/AgentCore.sol) | ERC-8004 NFT, decision history, execution hooks |
| [scripts/agent_runner.ts](scripts/agent_runner.ts) | Autonomous agent loop |
| [scripts/lib/](scripts/lib/) | Reasoning, Byreal, IPFS, status helpers |
| [frontend/](frontend/) | Public dashboard (Next.js, Wagmi, RainbowKit, Recharts) |
| [test/AgentCore.test.cjs](test/AgentCore.test.cjs) | Hardhat tests |

## Prerequisites

- Node.js 20 LTS (recommended; Hardhat warns on Node 22)
- Mantle Sepolia testnet MNT for gas
- Optional: OpenAI-compatible API key (`LLM_API_KEY`), Pinata JWT (`IPFS_PINATA_JWT`), WalletConnect project ID

## Setup

```bash
# Root — contracts & agent
npm install --legacy-peer-deps
cp .env.example .env
# Edit PRIVATE_KEY, optional LLM / IPFS / Byreal paths

npm run compile
npm test

# Deploy AgentCore + mint agent NFT
npm run deploy:sepolia
# Copy printed AGENT_CORE_ADDRESS, AGENT_TOKEN_ID, VAULT_ADDRESS into .env

# Run one agent cycle (writes agent_status.json)
npm run runner:once

# Frontend
cd frontend
cp .env.example .env.local
# Set NEXT_PUBLIC_AGENT_CORE_ADDRESS, etc.
npm install --legacy-peer-deps
npm run dev
```

## Environment variables

Root [`.env.example`](.env.example):

- `PRIVATE_KEY` — agent wallet (must match minted `agentWallets[tokenId]`)
- `AGENT_CORE_ADDRESS`, `AGENT_TOKEN_ID`, `VAULT_ADDRESS`
- `DRY_RUN=true` — simulate Byreal CLI (default)
- `USE_LLM=false` — set `true` + `LLM_API_KEY` for LLM reasoning
- `IPFS_PINATA_JWT` — pin decision JSON for transparency hashes
- `BYREAL_SKILLS_BIN`, `BYREAL_PERPS_CLI` — enable real DeFi execution when `DRY_RUN=false`

## Deploy dashboard (Vercel)

1. Import this repo in [Vercel](https://vercel.com).
2. Set **Root Directory** to `frontend`.
3. Add environment variables from [frontend/.env.example](frontend/.env.example).
4. Deploy. Update the Live demo table above with your URL.

```bash
cd frontend
npx vercel --prod
```

For local API access to `agent_status.json`, run the agent runner on a schedule (cron, Railway, etc.) and sync the file or point the dashboard at chain-only data.

## Byreal tooling

1. Clone [byreal-agent-skills](https://github.com/byreal-git/byreal-agent-skills) and [byreal-perps-cli](https://github.com/byreal-git/byreal-perps-cli).
2. Build/install CLIs per upstream README.
3. Set `BYREAL_SKILLS_BIN`, `BYREAL_PERPS_CLI`, fund the agent wallet on Mantle Sepolia.
4. Set `DRY_RUN=false` and run `npm run runner:once`.

## Contract verification

```bash
npx hardhat verify --network mantleSepolia <AGENT_CORE_ADDRESS> "<OWNER_ADDRESS>"
```

Requires `MANTLESCAN_API_KEY` in `.env` (see [Mantle docs](https://docs.mantle.xyz)).

## Demo video outline (≥ 2 min)

1. **Problem** — manual mETH/USDY balancing and drawdown risk (30s)
2. **Agent cycle** — terminal output: perception → LLM/rules → Byreal → on-chain tx (60s)
3. **Explorer** — `AgentCore` decision history + ERC-8004 stats (30s)
4. **Dashboard** — portfolio chart, CogStream, benchmark table (30s)

## Scripts

| Command | Description |
|---------|-------------|
| `npm run compile` | Compile Solidity |
| `npm test` | Run AgentCore tests |
| `npm run deploy:sepolia` | Deploy + mint on Mantle Sepolia |
| `npm run runner:once` | Single agent cycle |
| `npm run runner` | Continuous loop (`RUNNER_INTERVAL_MS`, default 10 min) |
| `npm run dev:frontend` | Next.js dev server |

## License

MIT
