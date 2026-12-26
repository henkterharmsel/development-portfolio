# Solana example: SPL staking vault

An Anchor program that stakes one SPL token and pays rewards in another, accrued
by time and stake weight. Stakers deposit into a pool, rewards stream at a fixed
per-second rate split across all stakers, and each staker claims their share.

This is representative of staking and vault work, not copied production code. It
is built on Anchor 0.31.1; the program compiles to a real deployable `.so` and is
tested end-to-end in LiteSVM. (Anchor's 1.x line had only just been released when
this was written, with its TypeScript client and test tooling not yet aligned, so
this targets 0.31.1.)

## Design

| Piece          | Choice                                                                          |
| -------------- | ------------------------------------------------------------------------------- |
| Custody        | Token vaults are PDAs owned by the pool. The program signs payouts with seeds.  |
| Rewards        | Fixed per-second rate, distributed by a reward-per-token accumulator.           |
| Accounts       | One `Pool` PDA per mint pair; one `StakeAccount` PDA per staker.                 |
| Access control | A single `authority` (checked with `has_one`) sets the rate and pause flag.     |
| Pause          | Blocks new stakes. Unstake and claim stay open, so a pause never traps funds.   |

### Reward accounting

Paying every staker by looping over them does not scale and does not fit a
compute budget. Instead the pool keeps one accumulator, `reward_per_token`, that
rises over time:

```
reward_per_token += elapsed * reward_rate * ACC_PRECISION / total_staked
earned(staker)    = staker.amount * (reward_per_token - staker.paid) / ACC_PRECISION
```

Each staker records the accumulator value it was last settled at (`paid`). The
difference since then, times its stake, is what it has earned. Accrual is settled
before every action that changes a balance, the rate, or the total staked, so a
stake, unstake, rate change, or claim each book rewards at the rate and weights
that applied over the elapsed interval. This is the Synthetix `StakingRewards`
model. `ACC_PRECISION` (1e12) keeps small stakes over short intervals from
rounding straight to zero. While nothing is staked the accumulator holds, so
emissions over an empty pool are not credited to anyone.

### Custody and signing

The staking and reward vaults are SPL token accounts owned by the pool PDA. No
private key controls staked funds: the program transfers out of the vaults by
signing CPIs with the pool seeds (`[b"pool", staking_mint, reward_mint, bump]`).
Listing a stake moves tokens into the vault; unstaking and claiming move them
back out under that signature.

## Instructions

```
initialize_pool   create the pool and its two vault PDAs, set the reward rate
fund_rewards      top up the reward vault (permissionless)
stake             deposit staking tokens, settle accrual
unstake           withdraw staking tokens (allowed while paused)
claim             pay out accrued rewards
set_reward_rate   authority: change emission rate (settles at the old rate first)
set_paused        authority: pause or unpause new stakes
```

## Build and test

Run these from this folder. `cargo-build-sbf` comes with the
[Solana CLI tools](https://docs.anza.xyz/cli/install); the Anchor CLI isn't
needed for the tests.

```bash
cargo-build-sbf --manifest-path programs/staking-vault/Cargo.toml   # produces target/deploy/staking_vault.so
cargo test                                                          # unit tests (reward math) + LiteSVM integration suite
```

`cargo test` runs two layers: pure-Rust unit tests of the accrual math, and an
integration suite that loads the compiled program into LiteSVM, sets the clock
explicitly, and asserts exact reward payouts across the stake, unstake, claim,
pause and access-control paths. Setting the clock is what makes time-based
rewards deterministic to test. The toolchain is pinned in `rust-toolchain.toml`.

Note that `cargo test` does not rebuild the program: the integration suite loads
whatever `target/deploy/staking_vault.so` is on disk, so build it first and
rebuild after any change to the program. `anchor test` does build-then-test in
one step; a CI job should run the build before `cargo test` so the suite never
runs against a stale binary.

The program id is a placeholder keypair. To deploy your own copy, `anchor keys
sync` replaces it with a locally generated one and changes the source, after
which you have to rebuild. You don't need it to run the tests. They derive PDAs
from the id in source, so they stay correct after a sync.

## What I would add for production

- A reward period with an end time, instead of an open-ended rate, and a way to
  withdraw rewards that were funded but never emitted over an empty pool.
- Support for SPL Token-2022 mints (the example uses the classic token program).
- A per-pool cap on the reward rate, and a timelock on authority actions.
- An audit.

## Trust assumptions

- The `authority` sets the reward rate and the pause flag. There is no on-chain
  cap on the rate here; a production deployment would bound it and put authority
  behind a multisig or timelock.
- Rewards are paid only while the reward vault holds enough tokens. Funding it is
  permissionless but not enforced; an underfunded claim fails rather than
  partially paying.
- Not audited. Portfolio code, not for production deployment as-is.
