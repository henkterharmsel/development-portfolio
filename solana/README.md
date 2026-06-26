# Solana examples

Anchor programs representative of Solana protocol work. One program per folder,
each self-contained with its own tests.

| Example                          | What it shows                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| [staking-vault](staking-vault/)  | SPL staking vault: PDA token custody, time-based reward accumulator, CPI signing.    |

Built on Anchor 0.31.1. Each program compiles to a real deployable `.so` and is
tested end-to-end in LiteSVM, with the clock set explicitly so time-based logic
is deterministic.

Each example has its own README with build and test instructions.
