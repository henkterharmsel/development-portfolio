# Lendore: lending, borrowing and perps on TX

Company: onXRP GmbH. Role: architecture and development; I am the only
developer on the codebase. Period: 2025 to present. lendore.xyz.

## What it is

A lending and borrowing protocol on TX (formerly Coreum), extended with a perps
product, liquidations, oracle integration (Band Protocol) and configurable risk
parameters. Users earn yield on deposits or borrow against their assets without
selling them.

## What I built

- The contracts in Rust/CosmWasm: credit manager, bank, params, health and
  swapper contracts (collateral, debt positions, interest accrual and the risk
  parameters that govern them), plus a separate perps module with synthetic
  positions, funding and market controls.
- The liquidation path: an off-chain liquidation bot that watches health
  factors and triggers on-chain liquidation.
- Oracle integration with Band Protocol: an oracle updater service, including
  the staleness and sanity checks around an external price feed.
- The web app, the backend services and a SubQuery indexer, with the position
  lifecycle modelled as a state machine and automated recovery for stuck or
  partially applied state.
- Operational alerts through Telegram.

## Engineering problems worth noting

**Liquidation is a race against price.** A position becomes liquidatable when its
collateral value falls below a threshold relative to its debt. The protocol has
to detect that, and a liquidator has to act, before the position goes
underwater and leaves bad debt. That means an off-chain watcher monitoring
health factors and an on-chain path that recomputes health at execution time and
refuses to liquidate a position that is actually healthy. The liquidator is
incentivized by a bonus and bounded by a close factor.

A flash-loan liquidator is the EVM expression of the same idea: borrow the debt asset, repay it, seize and swap the collateral,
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
