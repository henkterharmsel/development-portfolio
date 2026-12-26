# Henk ter Harmsel | Software engineering portfolio

I'm an independent software engineer based in the Netherlands. I like working
with small teams to figure out what to build and why, then building it together.
I've worked on products ranging from a fantasy cycling game to trading
platforms, and I've built a development kit to coordinate the coding agents I
use in my daily work.

Most of my work lives in private repositories. The case studies explain
decisions I made on real projects. The public code examples were written
separately for this portfolio and aren't deployed production code.

[Website](https://chaink.it) | [Selected work](https://chaink.it/#work) |
[Contact](https://chaink.it/#contact)

## Where to start

Pick the one closest to what you're looking for:

- **Full-stack or product:** [CyclingOracle](case-studies/05-cyclingoracle.md),
  one game on web and mobile with a shared, typed API.
- **Backend:** [the vault dashboard](dapp/vault-dashboard/), runnable TypeScript
  with an API, an event indexer and tests.
- **Mobile:** [Zerps](case-studies/04-zerps.md), a React Native trading app that
  signs on the user's own device.
- **AI-assisted development:**
  [how I use coding agents](case-studies/06-agentic-development-kit.md) to build
  and review software.
- **Technical leadership:** [Bidds](case-studies/01-bidds-marketplace.md), from
  leading a small team to being the only developer.
- **Solidity or RWA:** [the tokenized asset vault](evm/tokenized-asset-vault/),
  especially its architecture and security notes.
- **CosmWasm, NFTs or marketplaces:**
  [the CosmWasm marketplace](cosmwasm/nft-marketplace/).
- **Solana:** [the staking vault](solana/staking-vault/). It shows that I
  understand the account and PDA model. My production smart contract experience
  is in EVM and CosmWasm.

The [review guide](docs/REVIEW_GUIDE.md) goes further, with specific decisions
and files for each of these roles.

## Projects

The code behind these projects is private. The case studies describe what the
product does, my part in it and the decisions worth discussing.

| Project | What it is | My role |
| ------- | ---------- | ------- |
| [Zerps](case-studies/04-zerps.md) | Social trading app on the XRP Ledger, web and mobile | Lead engineer, since 2026 |
| [CyclingOracle](case-studies/05-cyclingoracle.md) | Fantasy cycling game, web and mobile (client project) | Lead developer, since 2026 |
| [Bidds](case-studies/01-bidds-marketplace.md) | NFT marketplace, launchpad and DEX on XRPL, Xahau and TX | CTO, since 2022; only developer since 2025 |
| [Lendore](case-studies/02-lendore-lending.md) | Lending and borrowing on TX, adapted from an existing protocol; perpetuals on testnet only | Architecture and development, since 2025 |
| [PSI Tech Solutions](case-studies/03-cross-chain-token.md) | DEX aggregation, multi-chain tokens and real-estate tokenization (no longer live) | Technical advisor and lead engineer, 2021–2025 |
| [Development kit](case-studies/06-agentic-development-kit.md) | Personal developer tooling for planning, building and reviewing with coding agents | Built with Claude, for my own use |

## About me

I've been building software since 2013 and working with blockchain technology
since 2021. I usually work across the whole product: deciding what to build with
the people behind it, designing the backend, building the web or mobile app, and
getting it running in production.

I work through my company, [Chaink](https://chaink.it). Zerps, Bidds and Lendore
are products of onXRP GmbH, where I'm CTO. CyclingOracle is a separate client
project. If you'd like to talk about a project or a role, you can
[reach me through my website](https://chaink.it/#contact).

## Depth of experience

- **Deep, in production:** TypeScript backends and web frontends; XRP Ledger
  and Xahau integration; smart contracts in Rust/CosmWasm on TX (formerly
  Coreum) and in Solidity on EVM chains; indexing chain data into queryable
  stores.
- **Recent, in production:** mobile apps with React Native/Expo (Zerps) and
  Capacitor (CyclingOracle), and dedicated market-data services (Zerps).
- **Part of how I work:** planning, building and reviewing software with coding
  agents. This is about [my own development process](https://chaink.it/#ai), not
  about AI features running for customers.
- **Adjacent:** Solana/Anchor. The staking vault in this repo shows the account
  and PDA model; it is a demonstration, not a production system.

## Public code examples

These examples follow patterns I have used in production, such as tokenized
assets, marketplaces, oracle integration, access control and event indexing,
without copying that code. They are tested, but written to be read, not deployed
as-is.

### Full-stack example

- [vault-dashboard](dapp/vault-dashboard/): a dApp over the
  [tokenized-asset-vault](evm/tokenized-asset-vault/). Wallet connection
  (wagmi/viem/RainbowKit) and SIWE, a tRPC API, and a viem event indexer into Postgres, in
  a Turborepo with clean-architecture layering. This shows the frontend and backend side of
  the work; it consumes the vault example above rather than reimplementing it.

### EVM examples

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

### CosmWasm examples

- [nft-marketplace](cosmwasm/nft-marketplace/): an escrow-based NFT marketplace.
  Sellers list a token by sending it to the contract via cw721 `SendNft`; on sale
  the contract reads the collection's cw721 royalty, splits the funds into
  royalty, platform fee and seller proceeds, and transfers the token to the buyer.
  `IndexedMap` storage indexed by seller, cw-ownable admin, custom errors and a
  cw-multi-test suite that deploys real cw721 collections alongside the
  marketplace. Built on the current crate generation (cosmwasm-std 2.2, cw721
  0.22).

See [cosmwasm/README.md](cosmwasm/README.md) for the index. A standard-CosmWasm
reimplementation of the TX (formerly Coreum) marketplace work behind Bidds.

### Solana examples

- [staking-vault](solana/staking-vault/) (Anchor): an SPL staking vault. Stakers
  deposit one token and earn another, accrued by time and stake weight through a
  reward-per-token accumulator. Token vaults are PDAs owned by the pool, so the
  program signs payouts with seeds and no key controls staked funds. Pausable
  stakes, single-authority config, and a suite that unit-tests the accrual math
  and runs the program end-to-end in LiteSVM with the clock set explicitly.

See [solana/README.md](solana/README.md) for the index. This example is about
staking and reward accounting, a different problem from the fractional ownership
in the EVM vault.

## Layout

| Path            | Contents                                                        |
| --------------- | --------------------------------------------------------------- |
| `case-studies/` | Written accounts of private projects and tooling.               |
| `dapp/`         | Full-stack dApp over the EVM vault: Next.js, tRPC, indexer.     |
| `evm/`          | Solidity examples, one project per folder.                      |
| `cosmwasm/`     | Rust/CosmWasm examples, one project per folder.                 |
| `solana/`       | Anchor/Rust examples, one program per folder.                   |
| `docs/`         | Reviewer guide.                                                 |

Each example keeps its own toolchain, tests and docs in its folder.

## Status

This is an active portfolio repo. The dApp, EVM, CosmWasm and Solana examples
are complete and tested. The case studies only state what I can back up: user
numbers only with the period they refer to, and a clear note where something is
testnet-only or no longer live.

## Verification

Each module keeps its own toolchain and tests. Both blocks below run from the
repository root. Every line runs in its own subshell, so you can paste a whole
block or run a single line. A failing line doesn't stop the ones after it, so
check the result of each.

### Portable checks

You need Git, [Foundry](https://getfoundry.sh), Node.js 20 or newer, Yarn 1 and
[rustup](https://rustup.rs). The Rust version is pinned per module, and rustup
picks it up automatically.

```bash
git submodule update --init --recursive
(cd evm/tokenized-asset-vault && forge build && forge test && forge coverage --report summary)
(cd evm/nft-lazy-mint && yarn install --frozen-lockfile && yarn compile && yarn test)
(cd cosmwasm/nft-marketplace && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test)
(cd solana/staking-vault && cargo fmt --check && cargo test --lib)
(cd dapp/vault-dashboard && npm ci && npm run db:generate -w @vault/db && npm test && npm run typecheck)
```

These are the same checks that GitHub Actions runs in
[.github/workflows/ci.yml](.github/workflows/ci.yml). For Solana that means only
the reward-accounting unit tests.

### Full Solana suite (local only)

The integration tests load the compiled program into LiteSVM, so it has to be
built for Solana's SBF target first. That takes `cargo-build-sbf`, which comes
with the [Solana CLI tools](https://docs.anza.xyz/cli/install). The first build
also downloads Solana's platform tools. The Anchor CLI isn't needed.

```bash
(cd solana/staking-vault && cargo-build-sbf --manifest-path programs/staking-vault/Cargo.toml && cargo test)
```

`cargo test` doesn't rebuild the program, so run the whole line again after a
change to the program.

Both blocks install from the lockfiles and only write to folders that git
ignores. Leave out `anchor keys sync` when you're just verifying: it writes a new
program id into the source.

### Notes

- The Foundry vault suite includes unit tests, fuzz tests and an invariant run.
  Local `forge coverage --report summary` currently reports 93.57% line coverage
  and 91.67% statement coverage across the Foundry module.
- The CosmWasm suite uses `cw-multi-test` with real cw721 collections.
- The Solana suite combines pure reward-accounting tests with LiteSVM
  integration tests against the compiled Anchor program.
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
