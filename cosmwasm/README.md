# CosmWasm examples

Rust/CosmWasm examples representative of the TX (formerly Coreum) contract work behind Bidds
and Lendore. One project per folder, each self-contained with its own tests.

| Example                              | What it shows                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| [nft-marketplace](nft-marketplace/)  | Escrow NFT marketplace: cw721 custody, collection royalties, fee split, IndexedMap, cw-ownable. |

The examples use the standard cw721 interface on the current crate generation
(cosmwasm-std 2.2, cw721 0.22), so they build and test anywhere. The production
contracts they are drawn from target Coreum with Coreum-specific bindings on the
1.x line, which do not port; each example's README notes the difference.

Each example has its own README with build and test instructions.
