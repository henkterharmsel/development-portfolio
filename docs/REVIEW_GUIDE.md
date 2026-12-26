# Review guide

Most of my production code is private, so this guide separates two things: the
**written accounts** in `case-studies/`, which explain decisions on real
projects, and the **public code** in this repo, which was written separately and
can be cloned and run.

Pick the section for your role:

- [Full-stack and product engineering](#full-stack-and-product-engineering)
- [Backend engineering](#backend-engineering)
- [React Native and mobile](#react-native-and-mobile)
- [AI-assisted development](#ai-assisted-development)
- [Technical leadership](#technical-leadership)
- [RWA / Solidity](#rwa--solidity--smart-contract-engineer)
- [Full-stack Web3](#full-stack-web3-engineer)
- [Marketplace / NFT / CosmWasm](#marketplace--nft--cosmwasm)
- [Cross-chain / IBC](#cross-chain--ibc--protocol-integration)
- [Solana](#solana)

## Full-stack and product engineering

**How do you keep a web and a mobile app in step?** At CyclingOracle the mobile
app packages the same frontend as the web app, so there's one frontend to build
and maintain. Both use one typed tRPC API, so incompatible changes can be caught
during development.

- Written account: [one frontend and one typed API](../case-studies/05-cyclingoracle.md#one-frontend-and-one-typed-api-for-web-and-mobile)
- Public code: the [tRPC router](../dapp/vault-dashboard/apps/api/src/router.ts)
  in the vault dashboard, a demo with the same project layout

**What happens when a technical choice affects the user?** Zerps can't sign or
reverse a trade for its users. That shaped what the app has to show before
someone signs.

- Written account: [self-custody in Zerps](../case-studies/04-zerps.md#self-custody-without-a-fragile-user-experience)

## Backend engineering

**How do you stop one failure from holding up everything else?** The scoring
jobs at CyclingOracle handle each game on its own and report failures at the
end.

- Written account: [scoring that fails per game](../case-studies/05-cyclingoracle.md#scoring-that-fails-per-game-not-for-everyone)

**When does data deserve its own service?** Zerps keeps ledger-wide trade and
wallet history apart from accounts and orders, and tests its transaction
decoding against captured ledger transactions.

- Written account: [market data](../case-studies/04-zerps.md#market-data-apart-from-the-transactional-store)
  and [testing against real transactions](../case-studies/04-zerps.md#testing-against-real-ledger-transactions)

**Can I see backend code?** Yes, in the vault dashboard. It's a demo, with its
limits listed in its README.

- Public code: the [use cases](../dapp/vault-dashboard/packages/core/src/usecases.ts)
  and the [indexer loop](../dapp/vault-dashboard/apps/indexer/src/index.ts)

## React Native and mobile

**How do you deal with states the app can't be sure about?** During a React
Native upgrade in Zerps, an unknown app state had to stay unknown instead of
counting as the user coming back.

- Written account: [the app state example](../case-studies/04-zerps.md#when-the-app-doesnt-know-its-own-state)
- The product: [Zerps on Google Play](https://play.google.com/store/apps/details?id=zerps.app)

**Do you always choose React Native?** No. Zerps uses React Native with Expo.
The [CyclingOracle](../case-studies/05-cyclingoracle.md#one-frontend-and-one-typed-api-for-web-and-mobile)
app uses Capacitor to package its web frontend, which avoids building and
maintaining the same screens twice.

There is no mobile code in this repo.

## AI-assisted development

**How do you know agent-written code does what was agreed?** The plan comes
first, a different agent reviews the actual diff against it, and automated
checks run separately. What goes to production is my responsibility.

- Written account: [how I use coding agents](../case-studies/06-agentic-development-kit.md)
- One example in detail: [a missing report is not a successful run](../case-studies/06-agentic-development-kit.md#a-missing-report-is-not-a-successful-run),
  with a shorter version on [chaink.it](https://chaink.it/#practical-example)

This is private tooling for my own development work. It doesn't show experience
with running AI agents for customers in production.

## Technical leadership

**How do you lead while still writing code?** At Bidds I decided what to build
with the founder and a small team, led the other developers and wrote key parts
myself. The case describes how I helped a colleague with a chain integration
without taking the work over, and a metadata decision I would make differently
today.

- Written account: [helping someone without taking over](../case-studies/01-bidds-marketplace.md#helping-someone-without-taking-over)
  and [metadata that could still be corrected](../case-studies/01-bidds-marketplace.md#metadata-that-could-still-be-corrected)

## RWA / Solidity / smart-contract engineer

Start with, in [evm/tokenized-asset-vault](../evm/tokenized-asset-vault/):

- [src/TokenizedAssetVault.sol](../evm/tokenized-asset-vault/src/TokenizedAssetVault.sol)
- [src/AssetRegistry.sol](../evm/tokenized-asset-vault/src/AssetRegistry.sol)
- [docs/ARCHITECTURE.md](../evm/tokenized-asset-vault/docs/ARCHITECTURE.md)
- [docs/SECURITY.md](../evm/tokenized-asset-vault/docs/SECURITY.md)
- [test/](../evm/tokenized-asset-vault/test/)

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

Start with, in [dapp/vault-dashboard](../dapp/vault-dashboard/):

- [packages/core/src/](../dapp/vault-dashboard/packages/core/src/)
- [packages/infrastructure/src/](../dapp/vault-dashboard/packages/infrastructure/src/)
- [apps/api/src/](../dapp/vault-dashboard/apps/api/src/)
- [apps/indexer/src/](../dapp/vault-dashboard/apps/indexer/src/)
- [apps/web/](../dapp/vault-dashboard/apps/web/)
- [the CyclingOracle case](../case-studies/05-cyclingoracle.md) for the
  production project this layout comes from

What this proves:

- Typed API and domain layering around an on-chain system.
- Chain-read fallback on a cold start, before the indexer has written its first
  snapshot.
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

- [cosmwasm/nft-marketplace/src/](../cosmwasm/nft-marketplace/src/)
- [cosmwasm/nft-marketplace/tests/marketplace.rs](../cosmwasm/nft-marketplace/tests/marketplace.rs)
- [evm/nft-lazy-mint/contracts/LazyMintERC1155.sol](../evm/nft-lazy-mint/contracts/LazyMintERC1155.sol)
- [evm/nft-lazy-mint/test/lazyMint.spec.ts](../evm/nft-lazy-mint/test/lazyMint.spec.ts)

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

- [Bidds: marketplace on XRPL, Xahau and TX](../case-studies/01-bidds-marketplace.md)
- [Lendore: lending on TX, adapted from an existing protocol](../case-studies/02-lendore-lending.md)
- [PSI: cross-chain tokens and DEX aggregation (no longer live)](../case-studies/03-cross-chain-token.md)
- [Zerps: trading on the XRP Ledger](../case-studies/04-zerps.md)

For public code, the Lendore case links to a test runner and native asset module
I wrote for TX in a fork of `cw-it`.

What this proves:

- Experience mapping one product across XRPL protocol objects and
  CosmWasm contracts on TX (formerly Coreum).
- IBC and TX smart-contract production experience at product level.
- Experience with multi-chain EVM tokens, and an understanding of the reliability
  questions in bridge flows: replays, double payouts and a second transaction
  that never lands. The case describes these as engineering considerations, not
  as an implementation you can inspect.

What it does not try to prove:

- A standalone public bridge implementation.
- Production experience on Solana.
- Go backend experience.

For RWA roles, the RWA vault together with the
[OMNI real-estate case](../case-studies/03-cross-chain-token.md#omni-real-estate-tokenization)
is the strongest path.

## Solana

Start with:

- [solana/staking-vault](../solana/staking-vault/), including the trust
  assumptions and production notes in its README

What this proves:

- Understanding of the account and PDA model, with program-owned token vaults and
  no key that controls staked funds.
- Reward accounting tested on its own and against the compiled program in
  LiteSVM.

What it does not try to prove:

- Production experience on Solana. My production smart contract work is in EVM
  and CosmWasm. This is a demonstration and hasn't been audited.

## Verification commands

The root [README](../README.md#verification) has the commands, which run from the
repository root. They come in two parts:

- **Portable checks**, the same ones CI runs: Foundry build/test/coverage,
  Hardhat compile/test, CosmWasm fmt/clippy/test, Solana fmt and
  reward-accounting unit tests, and dApp tests and typecheck.
- **The full Solana suite**, which is local only. It loads a compiled program
  from `target/deploy/staking_vault.so`, so it needs an SBF build before
  `cargo test`.
