# Review guide

This repo is meant to make private production experience reviewable without
copying client or company code. Use the sections below depending on the role.

## RWA / Solidity / smart-contract engineer

Start with:

- `evm/tokenized-asset-vault/src/TokenizedAssetVault.sol`
- `evm/tokenized-asset-vault/src/AssetRegistry.sol`
- `evm/tokenized-asset-vault/docs/ARCHITECTURE.md`
- `evm/tokenized-asset-vault/docs/SECURITY.md`
- `evm/tokenized-asset-vault/test/`

What this proves:

- RWA-specific vault design where price comes from an off-chain valuation instead
  of an ERC4626 balance ratio.
- Explicit oracle, liquidity-operator and admin-key trust boundaries.
- Lifecycle gating through a separate registry.
- Foundry unit tests, fuzz tests and invariant tests.
- Coverage discipline: local `forge coverage --report summary` currently reports
  93.57% line coverage and 91.67% statement coverage across the Foundry module.

Good interview questions:

- Why is this intentionally not ERC4626-compliant?
- What breaks if the settlement token is fee-on-transfer or rebasing?
- Why does the invariant exclude operator liquidity withdrawals?
- What production controls would you add around oracle rotation and role changes?

## Full-stack Web3 engineer

Start with:

- `dapp/vault-dashboard/packages/core/src/`
- `dapp/vault-dashboard/packages/infrastructure/src/`
- `dapp/vault-dashboard/apps/api/src/`
- `dapp/vault-dashboard/apps/indexer/src/`
- `dapp/vault-dashboard/apps/web/`
- `case-studies/05-cyclingoracle.md` for the production project this layout
  comes from

What this proves:

- Typed API and domain layering around an on-chain system.
- Chain-read fallback when the indexed read model is cold or stale.
- SIWE authentication with nonce replay protection and validity-window checks.
- viem-based event indexing into a persistence layer.
- Testable domain logic without requiring a live database, chain or wallet.

Good interview questions:

- What should change before running the indexer against a reorg-prone public
  chain?
- Where should Redis/session storage/rate limits be added for multiple API
  instances?
- Why keep the contract ABI/config in a separate package?

## Marketplace / NFT / CosmWasm

Start with:

- `cosmwasm/nft-marketplace/src/`
- `cosmwasm/nft-marketplace/tests/marketplace.rs`
- `evm/nft-lazy-mint/contracts/LazyMintERC1155.sol`
- `evm/nft-lazy-mint/test/lazyMint.spec.ts`

What this proves:

- cw721 escrow marketplace design with seller indexes and royalty-aware payout
  splitting.
- EIP712 lazy-mint vouchers, creator-derived token namespaces and ERC1155 supply
  caps.
- Clear handling of royalty-interface limitations and voucher-revocation trade
  offs.

Good interview questions:

- Why use escrow custody in the portable CosmWasm example?
- What are the consequences of reusable lazy-mint vouchers?
- How do the TX (formerly Coreum) production contracts differ from this portable
  cw721 version?

## Cross-chain / IBC / protocol integration

Start with:

- `case-studies/01-bidds-marketplace.md`
- `case-studies/02-lendore-lending.md`
- `case-studies/03-cross-chain-token.md`
- `case-studies/04-zerps.md`

What this proves:

- Experience mapping one product across XRPL protocol objects and
  CosmWasm contracts on TX (formerly Coreum).
- IBC and TX smart-contract production experience at product level.
- EVM cross-chain token and bridge-flow design awareness: idempotent source-event
  processing, replay protection and failure handling between non-atomic chain
  legs.

What it does not try to prove:

- A standalone public bridge implementation.
- Deep Solana/SVM production depth.
- Go backend experience.

For RWA roles, the existing RWA vault plus the OMNI real-estate case
study is the strongest path. A new cross-chain sample should only be added if the
role explicitly asks for bridge/token interoperability code, because otherwise it
can distract from the RWA/security story.

## Verification commands

The root `README.md` lists the main commands. CI runs the portable subset:

- Foundry build/test/coverage for the RWA vault.
- Hardhat compile/test for the lazy-mint ERC1155.
- CosmWasm fmt/clippy/test.
- Solana fmt and reward-accounting unit tests.
- dApp unit tests and typecheck.

The full Solana LiteSVM integration suite is intentionally local/manual because
it loads a compiled SBF program from `target/deploy/staking_vault.so`. Run
`anchor build` or `cargo-build-sbf` first, then `cargo test`.
