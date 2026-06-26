# development-portfolio

Representative public examples of my smart-contract and protocol work.

Most of my production code is private (client and company repositories), so
this repo exists to show how I actually design, document and test on-chain
systems without copying that code. The implementations here are inspired by
patterns I have shipped in production: tokenized assets, lending and
liquidation, marketplaces, oracle integration, access control and cross-chain
token flows. They are written to be read, not deployed as-is.

## For reviewers

If you only have a few minutes, start here:

- RWA / Solidity roles: read
  [evm/tokenized-asset-vault](evm/tokenized-asset-vault/) first, especially its
  architecture and security notes. It shows how I think about off-chain
  valuation, oracle trust, lifecycle control, liquidity risk and testable
  settlement math.
- Full-stack Web3 roles: read
  [dapp/vault-dashboard](dapp/vault-dashboard/) after the vault. It shows the
  application layer around the contract: wallet connection, SIWE, typed API,
  event indexing, Postgres persistence and clean domain boundaries.
- Marketplace / NFT / Coreum-CosmWasm roles: read
  [cosmwasm/nft-marketplace](cosmwasm/nft-marketplace/) and
  [evm/nft-lazy-mint](evm/nft-lazy-mint/). These map most directly to my
  marketplace and NFT-as-a-service production work.
- Solana roles: read [solana/staking-vault](solana/staking-vault/) as evidence
  that I understand the Solana account/PDA model and can ramp quickly. My deepest
  production smart-contract experience is EVM and CosmWasm/Coreum, not years of
  SVM-only work.

The case studies explain the production systems behind the examples. I am happy
to walk through the design decisions live, including what I would change before a
real deployment. A more detailed reviewer map is in
[docs/REVIEW_GUIDE.md](docs/REVIEW_GUIDE.md).

## Who I am

Henk ter Harmsel. Hands-on CTO and senior full-stack blockchain engineer.
Work history spans EVM/Solidity, CosmWasm/Rust on Coreum, XRPL protocol work
and Solana. Contact details are in my CV; the case studies below describe the
production systems these examples are drawn from.

## Layout

| Path            | Contents                                                        |
| --------------- | --------------------------------------------------------------- |
| `evm/`          | Solidity examples, one project per folder.                      |
| `cosmwasm/`     | Rust/CosmWasm examples, one project per folder.                 |
| `solana/`       | Anchor/Rust examples, one program per folder.                   |
| `dapp/`         | Full-stack dApp over the EVM vault: Next.js, tRPC, indexer.     |
| `case-studies/` | Engineering notes on production systems I built.                |
| `docs/`         | Reviewer guide and portfolio-level notes.                       |

Each example keeps its own toolchain, tests and docs in its folder.

## EVM examples

- [tokenized-asset-vault](evm/tokenized-asset-vault/) (Foundry): a real-world-asset
  vault. An `AssetRegistry` controls the lifecycle of tokenized assets, and a
  `TokenizedAssetVault` issues and redeems fractional shares against an off-chain
  valuation. Role-based access control, pausable emergency controls, an oracle
  interface with explicit trust assumptions, event design suited to indexing, and
  a test suite covering access control, reverts, rounding, staleness, fuzzing and
  a solvency invariant.

- [nft-lazy-mint](evm/nft-lazy-mint/) (Hardhat): a permissionless lazy-mint
  ERC1155. Creators sign EIP712 vouchers off-chain; buyers redeem them on-chain,
  which mints the token and pays the creator. Token ids carry their creator so
  minting needs no allowlist, with multi-recipient royalties and ERC2981
  compatibility. Modern stack (ethers v6, OpenZeppelin 5, custom errors).

See [evm/README.md](evm/README.md) for the index.

## CosmWasm examples

- [nft-marketplace](cosmwasm/nft-marketplace/): an escrow-based NFT marketplace.
  Sellers list a token by sending it to the contract via cw721 `SendNft`; on sale
  the contract reads the collection's cw721 royalty, splits the funds into
  royalty, platform fee and seller proceeds, and transfers the token to the buyer.
  `IndexedMap` storage indexed by seller, cw-ownable admin, custom errors and a
  cw-multi-test suite that deploys real cw721 collections alongside the
  marketplace. Built on the current crate generation (cosmwasm-std 2.2, cw721
  0.22).

See [cosmwasm/README.md](cosmwasm/README.md) for the index. A standard-CosmWasm
reimplementation of the Coreum marketplace work behind Bidds.

## Solana examples

- [staking-vault](solana/staking-vault/) (Anchor): an SPL staking vault. Stakers
  deposit one token and earn another, accrued by time and stake weight through a
  reward-per-token accumulator. Token vaults are PDAs owned by the pool, so the
  program signs payouts with seeds and no key controls staked funds. Pausable
  stakes, single-authority config, and a suite that unit-tests the accrual math
  and runs the program end-to-end in LiteSVM with the clock set explicitly.

See [solana/README.md](solana/README.md) for the index. The same DeFi primitive
as the EVM vault, written against the Solana account model.

## Full-stack example

- [vault-dashboard](dapp/vault-dashboard/): a dApp over the
  [tokenized-asset-vault](evm/tokenized-asset-vault/). Wallet connection
  (wagmi/viem/RainbowKit) and SIWE, a tRPC API, and a viem event indexer into Postgres, in
  a Turborepo with clean-architecture layering. This shows the frontend and backend side of
  the work; it consumes the vault example above rather than reimplementing it.

## Status

This is an active portfolio repo. The EVM, CosmWasm, Solana and dApp modules are
complete and tested. Items that need confirmation against the real systems are
marked as placeholders in the case studies rather than guessed.

## Verification

Each module keeps its own toolchain and tests. From a clean checkout:

```bash
git submodule update --init --recursive   # fetch the vault's Foundry deps (forge-std, OpenZeppelin)
cd evm/tokenized-asset-vault && forge test
cd evm/nft-lazy-mint && yarn install && yarn test
cd cosmwasm/nft-marketplace && cargo test
cd solana/staking-vault && cargo test
cd dapp/vault-dashboard && npm install && npm test
```

The repo also includes GitHub Actions CI in
[.github/workflows/ci.yml](.github/workflows/ci.yml). It runs the portable
verification set: Foundry build/test/coverage, Hardhat compile/test, CosmWasm
fmt/clippy/test, Solana reward-accounting unit tests, and dApp test/typecheck.

Local notes:

- The Foundry vault suite includes unit tests, fuzz tests and an invariant run.
  Local `forge coverage --report summary` currently reports 93.57% line coverage
  and 91.67% statement coverage across the Foundry module.
- The CosmWasm suite uses `cw-multi-test` with real cw721 collections.
- The Solana suite combines pure reward-accounting tests with LiteSVM
  integration tests against the compiled Anchor program. CI runs the portable
  unit proof; the full LiteSVM suite is a local/manual check because it requires
  an SBF build first.
- The dApp suite tests domain use cases, log normalization, SIWE verification,
  API routing, formatting, config and transaction-status behavior without
  requiring a live database or wallet.

## Provenance and license

This is my own work. The canonical source is
[github.com/henkterharmsel/development-portfolio](https://github.com/henkterharmsel/development-portfolio).
Copies hosted elsewhere are not maintained by me and may have been altered.

Two ways to confirm it is mine: the commits are signed with my SSH key and show
as Verified under my GitHub account, and the profiles I control link back here:

- [chaink.it](https://chaink.it)
- [LinkedIn](https://www.linkedin.com/in/henk-ter-harmsel/)
- [GitHub](https://github.com/henkterharmsel)

Copyright 2026 Henk ter Harmsel. Licensed under [CC BY-NC-ND 4.0](LICENSE): you
may read and share it with attribution, but not use it commercially, publish
modified versions, or present it as your own work.
