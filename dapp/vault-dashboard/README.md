# Full-stack example: vault dashboard

A dApp over the EVM [tokenized-asset-vault](../../evm/tokenized-asset-vault/): connect a
wallet, read the vault's state and your position, and deposit or redeem. The backend
indexes the vault's events into Postgres and serves them over a typed API.

Representative work, not copied production code. The stack mirrors the one I run on
CyclingOracle (Next.js, Hono + tRPC, Prisma, a Turborepo with clean-architecture
layering); the event indexer is the same approach as the SubQL indexing behind Bidds
and Lendore, written here against viem. It sits on top of the existing Foundry vault by
consuming its ABI rather than duplicating the contract.

## Layout

| Package / app             | Responsibility                                                     |
| ------------------------- | ------------------------------------------------------------------ |
| `apps/web`                | Next.js 15 dashboard, wallet integration (wagmi/viem/RainbowKit), SIWE |
| `apps/api`                | Hono + tRPC server, SIWE session, on-demand index trigger          |
| `apps/indexer`            | viem poll worker that ingests vault events                         |
| `packages/core`           | entities, ports, pure domain math, use cases (framework-free)      |
| `packages/infrastructure` | Prisma repos, viem chain reader, in-memory repos                   |
| `packages/di`             | typed composition root                                             |
| `packages/db`             | Prisma schema and client                                           |
| `packages/contracts`      | vault ABI, chain config, viem clients, revert decoding             |
| `packages/shared`         | Zod input schemas and display formatters                           |

The dependency rule is one-way: `core` knows nothing framework-specific, `infrastructure`
implements its ports with Prisma and viem, and the apps wire them together through `di`.
The web client gets end-to-end types from the API router. The chain is the source of truth
for state, with Postgres holding indexed history and snapshot rows.

## Build and test

```bash
npm install
npm test          # turbo: unit and integration suites across every package
npm run typecheck
```

The test suite needs no database, node, or wallet. Use cases run against in-memory
repositories, the indexer's log handling is tested as pure functions, and the SIWE verify
is exercised with a fixed keypair. Postgres, an Anvil node, and a wallet are only needed to
run the application for real.

## Run it locally

The chain is configurable and defaults to a local Anvil node. Point it at a testnet by
changing the environment; nothing here is deployed.

```bash
# 1. a local chain
anvil

# 2. deploy the vault and mocks; the address is written to deployments/local.json
#    first run only: `git submodule update --init --recursive` from the repo root
#    to fetch the vault's Foundry deps that onchain/ remaps against
cd onchain
forge script script/DeployLocal.s.sol --rpc-url http://127.0.0.1:8545 --broadcast

# 3. set the environment (see .env.example) with VAULT_ADDRESS and DATABASE_URL, then
npm run db:migrate -w @vault/db
npm run dev -w @vault/api
npm run dev -w @vault/indexer
npm run dev -w @vault/web
```

On a cold start, before the indexer has written its first snapshot, the API falls back to a
live chain read, so the dashboard is correct immediately. Once the indexer is running it
refreshes that snapshot every pass.

## What I would add for production

- Reorg-safe indexing: block confirmations before a block is treated as final, and a
  rollback path when the chain reorganizes.
- A shared nonce and session store (Redis) so SIWE works across more than one API instance.
- Rate limiting on the public endpoints, and request tracing and metrics.
- An allowlist of accepted RPC endpoints, and the settlement-token approval step in the
  deposit flow.
- End-to-end tests (Playwright) against an Anvil deployment in CI.

## Trust assumptions

- The read model can lag the chain. State reads fall back to a live chain read when the
  indexer is behind.
- The SIWE session is a signed httpOnly cookie. The mock oracle, registry and settlement
  token under `onchain/` exist only for local runs.
- Not audited. Portfolio code, not for production deployment as-is.
