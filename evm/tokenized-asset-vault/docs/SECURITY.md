# Security notes

Trust assumptions and known limitations for the EVM module. This is a portfolio
implementation and has not been audited. Do not deploy it to mainnet as-is.

## Trust assumptions

- **Oracle operator.** Whoever controls `IValuationOracle` sets the price holders
  transact at. A wrong or malicious price mints or redeems at the wrong value.
  This is a custodial valuation model, not market price discovery. The vault
  reduces but does not remove this trust: it rejects a zero price and enforces a
  staleness window, but it cannot tell whether a fresh, non-zero price is honest.
- **Liquidity operator.** `LIQUIDITY_ROLE` can move all on-chain settlement out
  via `withdrawLiquidity`. This is required to fund the off-chain asset and is the
  point where on-chain control ends. Holders rely on the operator to provision
  liquidity back for redemptions.
- **Admin keys.** In the reference deployment one account holds every role. That
  account is fully trusted. Production should split roles across multisigs and
  put a timelock in front of oracle rotation.

## Controls in the code

- **Reentrancy.** `deposit` and `redeem` are `nonReentrant` and follow
  checks-effects-interactions: state is read and validated, shares are burned,
  then settlement is transferred last.
- **Stale and zero prices.** Every price read goes through `_freshPrice`, which
  reverts on a zero price and on a timestamp older than `maxStaleness` or dated in
  the future. A future timestamp is treated as stale rather than reverting with an
  arithmetic panic.
- **Pausing.** The vault `pause` blocks issuance and redemption. The registry
  `pause` halts issuance across all dependent vaults but never blocks redemption,
  so holders can always exit a paused asset.
- **Rounding.** Both directions round in the vault's favor, so a holder cannot
  extract value through a deposit/redeem round-trip. Verified by fuzz and
  invariant tests.
- **SafeERC20.** Settlement transfers use `SafeERC20` to tolerate non-standard
  ERC20 return behavior.
- **Share accounting invariant.** At a fixed price and excluding operator
  liquidity moves, the invariant suite asserts that `previewRedeem(totalSupply)`
  never exceeds on-chain settlement, and that settlement equals total deposits
  minus total redemptions. This proves the mint/burn math cannot be gamed into
  over-redemption. It is not a real-world solvency guarantee: `LIQUIDITY_ROLE`
  can withdraw settlement (see Known limitations), so actual coverage is an
  operational property the operator must maintain, not one the contract enforces.

## Known limitations

- No timelock on `setOracle`. Oracle rotation is instant, which is the highest-
  impact single action in the system.
- A fee-on-transfer or rebasing settlement token would break the accounting,
  which assumes the amount transferred equals the amount requested. Use a standard
  ERC20 such as USDC.
- No issuance or redemption caps. A large deposit at a stale-but-in-window price
  is possible inside the staleness tolerance.
- On-chain settlement is operator-custodied: `LIQUIDITY_ROLE` can provision and
  withdraw settlement at will, and there is no on-chain proof that off-chain
  liquidity backs the reported NAV. Solvency is an operational property, surfaced
  through `liquidity()` and `totalManagedValue()`, not enforced on-chain.

## Before production

1. External audit.
2. Roles split across multisigs; timelock on oracle and role changes.
3. A real oracle adapter (Chainlink or Pyth) with the staleness window tied to
   the feed heartbeat.
4. Issuance and redemption caps.
5. `forge coverage` and slither in CI, with branch coverage gates.
