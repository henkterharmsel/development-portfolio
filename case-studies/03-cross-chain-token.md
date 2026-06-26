# Cross-chain tokens, DEX aggregation and protocol integration

Role: Technical advisor / CTO (part-time) and lead engineer at PSI Tech
Solutions. Period: Apr 2021 to present.

## What it is

A set of EVM protocol-integration work: a DEX aggregator on BNB Smart Chain,
multi-chain ERC20 token deployments, NFT contracts and a marketplace, and a
real-estate tokenization platform (OMNI Real Estate) with fractional ownership.

Status: the DEX aggregator and OMNI Real Estate are no longer live. The company
that funded that work wound the products down when its funding ended. The notes
below describe what was built.

## DEX aggregation

Routing across PancakeSwap, Uniswap and proprietary AMM pools on BNB Smart Chain.
On-chain price discovery with off-chain route optimization: the optimizer
searches paths and splits off-chain, and the chosen route is executed on-chain.

Problems worth noting:

- **Quotes go stale between decision and execution.** A route that was optimal
  when quoted can be worse by the time the transaction lands. The execution path
  has to enforce a minimum-out and a deadline so a stale or sandwiched route
  reverts rather than fills at a bad price.
- **Providers fail independently.** External AMMs and APIs time out, return
  garbage, or move price. Routing has to degrade: drop a failing venue, fall back
  to the next, and reconcile what actually executed against what was quoted. The
  multi-router fallback in my `liquidation-hub` work (try each V2 router, then a
  hop path, then Balancer) is the same pattern applied to swaps.

## Multi-chain tokens and bridge flows

ERC20 token implementations deployed across Base, Arbitrum One, Polygon,
Ethereum, Optimism, Avalanche and BNB Smart Chain, with bridge work moving value
between chains. The recurring hard part is that a cross-chain transfer is two
transactions on two chains with no shared atomicity: funds are locked or burned
on the source, then released or minted on the destination. The design has to be
safe against a destination transaction that never lands, replays, and
double-spends. That means idempotent processing keyed on the source event, and a
clear answer to "what happens if the second leg fails."

## NFT contracts and marketplace

NFT contracts and a marketplace deployed on BNB Smart Chain and Polygon, across
both mainnet and testnet. Standard collection, minting and trading flows, with
the same indexing-first approach to reads used at Bidds.

## OMNI Real Estate tokenization

On-chain real estate with fractional ownership, contract-based property
management and investor distribution. This is the production lineage of the EVM
module in this repo. The `TokenizedAssetVault` is a clean, public re-expression
of the core problem OMNI solves: issuing fractional shares against a real-world
asset whose value is set off-chain, with explicit handling of the trust boundary
between on-chain shares and the off-chain asset.

## Connection to the code here

The EVM module is the direct descendant of the OMNI tokenization work and the
oracle/routing discipline from the aggregator. The minimum-out, deadline and
provider-failure thinking from aggregation is why the vault treats its oracle as
untrusted-but-bounded rather than authoritative.
