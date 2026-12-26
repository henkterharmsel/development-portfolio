# Cross-chain tokens, DEX aggregation and protocol integration

Role: Technical advisor / CTO (part-time) and lead engineer at PSI Tech
Solutions. Period: April 2021 to March 2025.

## What it is

A set of EVM protocol-integration work: a DEX aggregator on BNB Smart Chain,
multi-chain ERC20 token deployments, NFT contracts and a marketplace, and a
real-estate tokenization platform (OMNI Real Estate) with fractional ownership.

Status: the DEX aggregator and OMNI Real Estate are no longer live. The company
that funded that work wound the products down when its funding ended. The notes
below describe the work and the engineering questions that came with it.

## DEX aggregation

Routing across PancakeSwap, Uniswap and proprietary AMM pools on BNB Smart Chain.
On-chain price discovery with off-chain route optimization: the optimizer
searches paths and splits off-chain, and the chosen route is executed on-chain.

Problems worth noting:

- **Quotes go stale between decision and execution.** A route that was optimal
  when quoted can be worse by the time the transaction lands. A minimum output
  and a deadline help limit the impact of price movements and prevent execution
  outside the user's accepted conditions.
- **Providers fail independently.** External AMMs and APIs time out, return
  garbage, or move price. Routing has to keep working when one of them is
  unavailable, and what was executed can differ from what was quoted.

## Multi-chain tokens and bridge flows

ERC20 token implementations deployed across Base, Arbitrum One, Polygon,
Ethereum, Optimism, Avalanche and BNB Smart Chain, with bridge work moving value
between chains.

What makes this kind of work difficult in general is that a cross-chain transfer
is two transactions on two chains with no shared atomicity: funds are locked or
burned on the source, then released or minted on the destination. The questions
to answer for any bridge flow are what happens if the second transaction never
lands, how a replay is recognised, and how to make sure the same transfer is
never paid out twice. These are engineering considerations, not a description of
one specific implementation.

## NFT contracts and marketplace

NFT contracts and a marketplace deployed on BNB Smart Chain and Polygon, across
both mainnet and testnet. Standard collection, minting and trading flows, with
the same indexing-first approach to reads used at Bidds.

## OMNI Real Estate tokenization

On-chain real estate with fractional ownership, contract-based property
management and investor distribution. The core problem was issuing fractional
shares against a real-world asset whose value is set off-chain, with a clear
trust boundary between the on-chain shares and the asset itself.

## Connection to the code here

The [EVM vault](../evm/tokenized-asset-vault/) takes on the same core problem as
OMNI. It was written separately for this portfolio, contains no code from that
project and was never part of it. The way it handles its oracle, with explicit
limits instead of blind trust, is informed by the pricing questions above.
