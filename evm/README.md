# EVM examples

Solidity examples, one project per folder. Each is self-contained with its own
toolchain, tests and docs.

| Example                                         | Toolchain | What it shows                                                                                                      |
| ----------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------ |
| [tokenized-asset-vault](tokenized-asset-vault/) | Foundry   | RWA vault: asset registry, oracle-priced fractional shares, role-based access, pausable, fuzz and invariant tests. |
| [nft-lazy-mint](nft-lazy-mint/)                 | Hardhat   | Lazy-mint ERC1155: EIP712 voucher minting, creator-namespaced token ids, multi-recipient royalties, ERC2981.       |

Two toolchains on purpose: Foundry for the Solidity-native suite, Hardhat with
TypeScript for the stack I use day to day on token and NFT work.

Each example has its own README with build and test instructions.
