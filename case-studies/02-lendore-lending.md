# Lendore: lending, borrowing and perps with a custom liquidation engine

Role: CTO and lead engineer. Built at Bidds, Jan 2022 to present.

## What it is

A decentralized lending and borrowing protocol on Coreum, extended with a perps
product, a custom liquidation engine, oracle integration (Band Protocol) and
configurable risk parameters. lendore.xyz.

Status: lending and borrowing are live on lendore.xyz. Perps are on testnet.

## What I owned

- Lending and borrowing contracts in Rust/CosmWasm: collateral, debt positions,
  interest accrual, and the risk parameters that govern them.
- The liquidation engine: detecting unhealthy positions and unwinding them
  safely, including the off-chain watcher that triggers on-chain liquidation.
- Oracle integration with Band Protocol, including the staleness and sanity
  checks around an external price feed.
- The perps layer: synthetic positions and funding, as a phase built on top of
  the lending core.
- Backend services and the position lifecycle state machine, with automated
  recovery for stuck or partially-applied state.

## Engineering problems worth noting

**Liquidation is a race against price.** A position becomes liquidatable when its
collateral value falls below a threshold relative to its debt. The protocol has
to detect that, and a liquidator has to act, before the position goes
underwater and leaves bad debt. That means an off-chain watcher monitoring
health factors and an on-chain path that recomputes health at execution time and
refuses to liquidate a position that is actually healthy. The liquidator is
incentivized by a bonus and bounded by a close factor.

The flash-loan liquidator in my `liquidation-hub` work is the EVM expression of
the same idea: borrow the debt asset, repay it, seize and swap the collateral,
return the loan, keep the spread, all atomically. Different chain, same race.

**Oracles are the trust boundary.** A lending protocol is only as safe as its
price feed. A stale price lets someone borrow against collateral that has already
dropped; a manipulated price drains the pool. The integration enforced a
staleness window and rejected obviously bad prices rather than acting on them.
The `IValuationOracle` and `_freshPrice` guard in this repo's EVM module are the
distilled version of that lesson: never act on a zero or stale price.

**Position lifecycle as an explicit state machine.** Open, accrue, partially
repay, get liquidated, close. With async flows between the contract, the watcher
and the backend, partial failures happen. Modeling the lifecycle as an explicit
state machine with defined transitions, rather than implicit status flags, made
recovery tractable: the system can always tell what state a position is in and
what transition is legal next. The registry lifecycle in the EVM module uses the
same discipline of explicit, validated transitions.

## Connection to the code here

The oracle trust model, the staleness guards, and the explicit lifecycle state
machine in the EVM module are all directly informed by Lendore. The vault's
`InsufficientLiquidity` and liquidity-provisioning design also come from thinking
about who is on the hook when on-chain funds are not enough to cover an obligation.
