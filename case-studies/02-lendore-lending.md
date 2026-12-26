# Lendore: lending and borrowing on TX

Company: onXRP GmbH. Role: architecture and development. Period: 2025 to
present. [lendore.xyz](https://lendore.xyz)

Status: lending and borrowing are live on mainnet. The perpetuals extension only
runs on testnet.

## What it is

A lending and borrowing protocol on TX (formerly Coreum). Users earn yield on
deposits or borrow against their assets without selling them. Around the
contracts there is a web app, a backend, an indexer and services for prices and
liquidations.

## What I started from, and what I did

I didn't write the lending protocol from scratch. Lending contracts are a bad
place to be original if a proven design already exists, so I chose an existing
lending implementation as the starting point. The basic structure of accounts,
lending pools and health checks comes from there.

My work was turning that into a product on TX:

- Adapting the Rust/CosmWasm contracts to the chain. TX has its own native
  tokens and NFTs, so a credit account, for example, is represented by a native
  NFT instead of a separate NFT contract.
- Price data: an oracle integration with Band Protocol and a service that keeps
  the on-chain prices up to date.
- A liquidation service that looks for risky loans.
- The web app, the backend services and a SubQuery indexer.
- Test tooling for TX, described below.
- Operational alerts through Telegram.

The perpetuals extension came later and isn't part of the original base. I made
the design decisions, and Claude did the implementation with my direction,
review and changes.

## Engineering decisions worth noting

### The contract has the last word on a liquidation

A position can be liquidated when its collateral, adjusted for risk, is no
longer worth enough compared to its debt. That has to happen before the position
goes underwater and leaves bad debt. A separate service scans accounts and
submits liquidations, but what it saw may be outdated by the time the
transaction executes. The contract therefore calculates the health of the
position again and refuses if it has recovered. When an attempt fails, the
service looks at the account again in a later scan instead of resending the same
transaction.

### Oracles are the trust boundary

A lending protocol is only as safe as its price feed. A stale price lets someone
borrow against collateral that has already dropped, and a manipulated price can
drain the pool. The oracle contract rejects a price that is older than the
configured limit, and monitoring sends an alert when updates stop coming in.
This doesn't remove the need to trust the source of the price. It limits how
long a problem there can go unnoticed.

### Test tooling that speaks the chain's own messages

One of the harder parts wasn't the lending logic, but getting the testing tools
to work with TX. The existing `cw-it` framework supported other chains, and
replacing TX's native assets with standard token contracts would have meant
testing something that behaves differently from the real chain. I added a runner
for TX and modules that model its native token and NFT messages, including
issuing, minting and burning.

That code is public, in a fork of `cw-it`: the
[test runner](https://github.com/onxrp/cw-it/blob/master/src/coreum_test_app.rs)
and the
[native asset module](https://github.com/onxrp/cw-it/blob/master/src/multi_test/modules/token_factory_coreum.rs).
It models the behaviour we needed, not the entire chain.

### Designing perpetuals for a market with little liquidity

One of the challenges was designing a perpetuals market without assuming a large
amount of liquidity would be available at launch. I wanted the platform's
capacity to grow with the available liquidity, while limiting the risk of taking
on positions it couldn't cover. The extension has only run on testnet so far.

## Connection to the code here

The oracle trust model and the staleness guard in the
[EVM vault](../evm/tokenized-asset-vault/) are informed by this work.
`IValuationOracle` and `_freshPrice` show the idea in a small form: never act on
a zero or stale price. The vault's `InsufficientLiquidity` handling comes from
the same question of who is on the hook when on-chain funds don't cover an
obligation.
