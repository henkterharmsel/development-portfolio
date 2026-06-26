# EVM module: tokenized asset vault

A primary-issuance vault for a single tokenized real-world asset (RWA), with an
on-chain registry controlling the asset lifecycle. The share price tracks an
off-chain valuation read from an oracle, which is the part that makes an RWA
vault different from a normal ERC4626.

## Contracts

| Contract                      | Responsibility                                                  |
| ----------------------------- | --------------------------------------------------------------- |
| `AssetRegistry`               | Lifecycle and status of tokenized assets. Holds no funds.       |
| `TokenizedAssetVault`         | Issues and redeems ERC20 shares against an asset at oracle NAV. |
| `interfaces/IValuationOracle` | Pull oracle for the settlement value of one share.              |
| `interfaces/IAssetRegistry`   | The narrow registry view a vault depends on.                    |

## Why it is built this way

A compliant ERC4626 vault prices shares from the ratio of held assets to share
supply. That assumes every backing asset lives on-chain. A real-world asset
does not: settlement tokens are moved off-chain to fund the underlying, and the
share value comes from a valuation, not from the contract balance. So this vault
is ERC4626-inspired but intentionally not compliant. Pricing comes from the
oracle.

Two consequences follow from that choice, both deliberate:

1. On-chain redemption is bounded by on-chain settlement liquidity. If the
   operator has moved funds off-chain to buy the asset, redemptions revert with
   `InsufficientLiquidity` until liquidity is provisioned back. This is a
   primary-issuance model, not a secondary market.
2. The ERC4626 first-depositor inflation attack does not apply. Because price is
   oracle-driven and independent of the contract balance, donating settlement
   tokens does not move the share price. There is a test for this.

Full reasoning is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Trust
assumptions and known limitations are in [docs/SECURITY.md](docs/SECURITY.md).

## Lifecycle

The registry drives what the vault will allow:

```
Pending   registered, not usable
Active    verified, issuance and redemption allowed
Suspended issuance halted, redemption still allowed (soft stop)
Retired   wind-down, issuance halted permanently, redemption allowed
```

Pausing the registry is a system-wide issuance kill switch. Pausing the vault is
the hard emergency stop and blocks both issuance and redemption.

## Money flow

```
deposit             settlement in,  shares minted at NAV
withdrawLiquidity   settlement out to fund the off-chain asset (operator)
provisionLiquidity  settlement back in to honor redemptions (operator)
redeem              shares burned, settlement out at NAV
```

## NAV math

Shares are 18 decimals. The oracle returns the settlement value of one whole
share in the settlement token's own smallest unit. For a 6-decimal stablecoin a
price of `1_050_000` means one share is worth 1.05 settlement tokens.

```
shares minted   = assets * 1e18 / pricePerShare   (rounded down)
assets returned = shares * pricePerShare / 1e18    (rounded down)
```

Both directions round down, so rounding always favors the vault and a holder can
never redeem for more than they paid in. A position too small to redeem for even
one settlement unit reverts rather than burning shares for nothing.

## Build and test

```bash
git submodule update --init --recursive   # forge-std and OpenZeppelin
forge build
forge test
forge test --gas-report
forge fmt --check
```

The suite covers unit flows, access control on every privileged function, revert
paths with explicit custom errors, oracle staleness and zero-price guards,
rounding edge cases, fuzzed deposit/redeem round-trips, and an invariant run
asserting the vault stays solvent against outstanding shares and that on-chain
settlement always equals deposits minus redemptions.

## What I would add for production

- A timelock on `setOracle` and on role changes. Rotating the oracle is the most
  sensitive action in the system and should not be instant.
- Per-account or per-epoch issuance and redemption caps.
- A formal oracle adapter (Chainlink or Pyth) behind `IValuationOracle`, with the
  staleness window enforced against the feed's own heartbeat.
- An audit, and `forge coverage` gates in CI.
- Upgradeability decision recorded explicitly. This module is non-upgradeable on
  purpose; see the architecture note.

## Dependencies

- Foundry (forge 1.5+).
- OpenZeppelin Contracts 5.x (`AccessControl`, `Pausable`, `ReentrancyGuard`,
  `ERC20`, `SafeERC20`), vendored under `lib/`.
