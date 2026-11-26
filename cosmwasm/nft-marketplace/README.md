# CosmWasm example: NFT marketplace

An escrow-based NFT marketplace contract. Sellers list a token by sending it to
the contract; the contract holds it, and on sale splits the funds into a royalty,
a platform fee and seller proceeds, then transfers the token to the buyer.

This is a portable, standard-CosmWasm reimplementation of the marketplace pattern
I built in production on TX (formerly Coreum). The production contracts use Coreum-specific
bindings (coreum-wasm-sdk, native assetnft, coreum-test-tube), which only run on
Coreum. This example uses the standard cw721 interface so it builds, tests and
reads anywhere. It targets the current crate generation (cosmwasm-std 2.2,
cw-storage-plus 2.0, cw721 0.22); Coreum production still runs the 1.x line, so
this is the same pattern written against the toolchain I would use on a new
contract today. The contract patterns are the same: typed messages, an
IndexedMap, custom errors, cw-ownable, and event attributes designed for
indexing.

## Design

| Piece           | Choice                                                                       |
| --------------- | ---------------------------------------------------------------------------- |
| Custody         | Escrow. Listing transfers the token to the contract via cw721 `SendNft`.     |
| Royalties       | Read from the collection's cw721 royalty config at sale time.                |
| Fees            | Platform fee in basis points, capped, paid to a configurable recipient.      |
| Access control  | cw-ownable for the admin; sellers are authorized by holding the listing.     |
| Storage         | `IndexedMap` keyed by (collection, token_id), indexed by seller.             |

### Why escrow custody

The seller sends the NFT to the marketplace with `SendNft`, which triggers the
`ReceiveNft` hook and records a listing. The contract now holds the token, so a
buyer is guaranteed it can be delivered, and the seller cannot sell it elsewhere
while it is listed. Cancelling returns the token. This is the standard cw721
marketplace pattern. The production Coreum version avoids custody by checking
ownership through native NFT queries and authz, which is a Coreum-specific
optimization that does not port.

### Royalties without coupling

cw721 0.22 carries royalties on the collection itself: a `RoyaltyInfo` with a
payment address and a `share` of the sale price. On a sale the contract queries
the collection's info, reads that share, and pays it out. A collection with no
royalty config simply yields nothing and the sale proceeds with no royalty, so
the marketplace works with any cw721. The contract speaks the query interface
directly rather than depending on a specific NFT implementation. There is a test
for both paths.

### Fund split

```
price = royalty + platform_fee + seller_proceeds
```

The platform fee rounds down and is capped (`MAX_FEE_BPS`). The split fails
closed: if a misconfiguration ever made fee plus royalty exceed the price, the
sale reverts rather than paying out more than was sent. Each non-zero portion is
a separate `BankMsg::Send`.

## Money flow

```
SendNft (ListNft payload)  seller -> marketplace, token escrowed, listing stored
Buy (price as funds)       buyer pays; royalty, fee, proceeds paid out; token -> buyer
CancelListing              token returned to seller, listing removed
```

## Build and test

```bash
cargo test                                          # cw-multi-test integration suite
cargo fmt --check
cargo clippy --all-targets
cargo build --release --target wasm32-unknown-unknown --lib   # deployable wasm
```

The toolchain is pinned in `rust-toolchain.toml` (1.88), so the commands work
without selecting a toolchain by hand. The test suite deploys real cw721-base
collections (one with a royalty, one without) alongside the marketplace and
checks the custody, royalty split, fee, ownership transfer, cancel, authorization
and pricing paths.

## What I would add for production

- Offers and auctions. This example is fixed-price only to stay legible.
- Expiry on listings and a sweep to clear stale ones.
- An allowlist of accepted denoms, instead of accepting whatever denom a listing
  names.
- Schema generation (`cosmwasm-schema`) and a CI job that builds the optimized
  wasm with the CosmWasm optimizer.
- An audit.

## Trust assumptions

- The admin (cw-ownable owner) sets the platform fee and its recipient, within
  the `MAX_FEE_BPS` cap.
- The royalty share comes from the collection contract. cw721-base caps it at
  10%, but the marketplace works with any cw721 implementer and does not rely on
  that cap. A share above 100% is treated as invalid and ignored, so the sale
  goes through with no royalty rather than being blocked by a bogus value. For a
  share up to 100% the split is computed and the math protects the buyer (never
  overpays) and the contract (never pays out more than received); if fee plus
  royalty would exceed the price the sale reverts rather than overpaying. A
  marketplace operator would still allowlist collections in practice.
- Not audited. Portfolio code, not for production deployment as-is.
