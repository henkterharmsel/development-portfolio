# EVM example: lazy-mint ERC1155

A permissionless lazy-mint ERC1155 with multi-recipient royalties. A creator
signs a voucher off-chain; a buyer redeems it on-chain, which mints the token
and pays the creator. The creator pays no gas to list.

This is a modern-stack reimplementation of the NFT-as-a-service pattern I built
in production (ERC1155, EIP712 lazy minting, Rarible-style multi-recipient
royalties), here on Hardhat with ethers v6, OpenZeppelin 5 and custom errors.

## Design

| Piece                  | Choice                                                                 |
| ---------------------- | ---------------------------------------------------------------------- |
| Standard               | ERC1155 (semi-fungible: one id can have many units)                    |
| Minting                | Lazy: EIP712-signed voucher, redeemed and paid for by the buyer        |
| Authorization          | Token id encodes its creator; only that creator can sign valid vouchers |
| Royalties              | Multi-recipient `LibPart` split, plus ERC2981 for compatibility        |
| Access control         | `AccessControl` (admin, pauser, uri-setter); creators need no role     |
| Emergency control      | `ERC1155Pausable` (pausing blocks mints and transfers)                 |

### Why token ids carry the creator

A token id packs the creator address in its high 160 bits and a per-creator
index in the low 96 bits (see `LibTokenId`). That gives every creator their own
id namespace with no registry, and lets `redeem` require that a voucher was
signed by the address that owns the id. A creator can only mint into their own
ids, so minting is permissionless without an allowlist.

### Reusable vouchers and locked terms

One voucher is redeemed by many buyers until the supply cap is reached. On the
first redemption the id's immutable properties (max supply, metadata URI, royalty
split) are locked and hashed. Later vouchers for the same id must carry the same
terms or they revert with `TermsMismatch`. Price is deliberately left out of that
hash, so a creator can sign vouchers at different prices for the same id without
changing what the token is. A signed voucher cannot be revoked, though: it stays
valid up to the supply cap, so re-signing only lets the effective price ratchet
down (an older, cheaper voucher remains usable). Per-voucher revocation would
need a nonce or cancel list, which this example leaves out.

### Royalties

Royalties are stored per id as a list of recipients in basis points
(`getRoyalties`). ERC2981 `royaltyInfo` is also implemented, returning the first
recipient and the summed amount, for marketplaces that only read the single
-recipient interface. This contract records royalties; it does not split or
enforce payouts on-chain, which is the same division of responsibility most
royalty registries use.

## Trust assumptions and limitations

- Payment forwards to the creator with a low-level call inside a `nonReentrant`
  redeem that follows checks-effects-interactions. A creator contract that
  reverts on receive makes its own paid mints fail; free mints are unaffected.
- ERC2981 cannot express a multi-recipient split. Integrators that need the full
  breakdown must read `getRoyalties`.
- Signature replay across deployments and chains is prevented by the EIP712
  domain (name, version, chainId, verifying contract).
- Not audited. Portfolio code, not for production deployment as-is.

## Build and test

```bash
yarn install
yarn compile
yarn test
```

## Stack

Hardhat, TypeScript, ethers v6, OpenZeppelin Contracts 5.x, Solidity 0.8.24
(Cancun). Tests use mocha, chai and hardhat-chai-matchers with typechain types.
