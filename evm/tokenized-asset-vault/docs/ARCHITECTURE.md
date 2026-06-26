# Architecture: tokenized asset vault

This note explains the design decisions behind the EVM module and the reasoning
that is not obvious from the code.

## Problem

Tokenizing a real-world asset means issuing on-chain shares whose value is set
off-chain. Rent rolls, appraisals, fund NAVs and audit reports do not live on a
blockchain. The contract has to accept that the source of truth is external and
build the trust boundary around it explicitly, rather than pretending the asset
is fully on-chain.

## Two contracts, split by concern

`AssetRegistry` and `TokenizedAssetVault` are separate because they change for
different reasons and are operated by different people.

The registry is a catalogue. It records which assets exist, who verified them,
their lifecycle status and a pointer to off-chain documentation. It holds no
funds. In a real deployment one registry serves many vaults, and the team that
onboards and verifies assets is not the team that runs vault liquidity.

The vault holds funds and does the share math for one asset. It depends on the
registry only through `IAssetRegistry`, which exposes two booleans: `isIssuable`
and `isRedeemable`. Narrowing the dependency to that interface means the registry
implementation can change without touching vault code, and a vault can be tested
against a trivial mock registry.

## Pricing: why not ERC4626

ERC4626 derives share price from `totalAssets() / totalSupply()`. That is correct
when all backing assets are ERC20 tokens held by the vault. For an RWA it is
wrong, because the backing asset is off-chain and the on-chain balance is just
working liquidity for redemptions.

So pricing is oracle-driven. `IValuationOracle.valuation()` returns the
settlement value of one whole share. Deposits mint at that price, redemptions pay
at that price. The vault balance does not enter the price calculation.

This has a useful side effect: the ERC4626 first-depositor inflation attack,
where an attacker donates assets to skew the share ratio, does not apply. The
ratio is not used. `test_donation_doesNotMovePrice` pins this down.

The cost is that the vault can be under-collateralized on-chain at any moment,
because the operator moves settlement off-chain to fund the asset. That is not a
bug; it is the model. Redemption checks on-chain liquidity and reverts with
`InsufficientLiquidity` when funds are not available, instead of paying out money
that is not there.

## Liquidity is an operator responsibility

`withdrawLiquidity` and `provisionLiquidity` are the bridge between on-chain
settlement and the off-chain asset. They move settlement tokens without touching
share supply. Withdrawing funds the asset purchase; provisioning tops the vault
back up so redemptions can be honored. Both are gated by `LIQUIDITY_ROLE`.

Keeping enough liquidity against redemption demand is an operational problem, not
a contract guarantee. The contract's job is to never lie about it: NAV is always
reported from the oracle, available liquidity is always queryable via
`liquidity()`, and redemptions fail loudly when liquidity is short.

## Rounding

Both directions round down. Deposit rounds shares down; redeem rounds assets
down. The invariant is that a holder can never extract more settlement than they
put in through a deposit/redeem round-trip at a constant price, and the vault
stays solvent against the sum of all outstanding shares. The fuzz and invariant
tests check both. A position so small that redemption rounds to zero settlement
reverts rather than burning shares for nothing.

## Access control

`AccessControl` with split roles rather than a single owner:

- Registry: `REGISTRAR_ROLE` registers, `VERIFIER_ROLE` verifies and changes
  status, `PAUSER_ROLE` is the system issuance kill switch.
- Vault: `PAUSER_ROLE` is the hard emergency stop, `ORACLE_ADMIN_ROLE` rotates
  the oracle and staleness window, `LIQUIDITY_ROLE` moves settlement.

The roles are separable so verification, treasury and emergency response can sit
with different multisigs. In the reference deployment a single admin holds all of
them, which is the part most in need of hardening before production.

## Upgradeability

This module is non-upgradeable on purpose. The contracts are small enough to
redeploy, and a proxy adds an admin key that is itself a large attack surface for
a system that already trusts an oracle operator. If upgradeability is required,
the cleaner path is a new vault version plus a migration that lets holders redeem
from the old vault and deposit into the new one, rather than a transparent or
UUPS proxy over live share accounting. This is a design position, not a constraint
of the code.

## What is intentionally out of scope

- Secondary trading of shares. Shares are a standard ERC20 and can be transferred,
  but there is no on-chain market here.
- Fees, both management and performance. They would sit on deposit and redeem and
  are left out to keep the core legible.
- KYC and transfer restrictions. A real RWA usually needs an allowlist or an
  ERC-3643 style permissioned token; that belongs in a separate layer.
