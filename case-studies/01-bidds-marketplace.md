# Bidds: NFT marketplace, DEX and on-chain name service

Role: CTO and lead engineer. Period: Jan 2022 to present (formerly onXRP).

Scale: roughly 40K users and roughly $30M trading volume. These are approximate,
point-in-time figures.

## What it is

A multi-product platform across XRPL, Coreum and Xahau: an NFT marketplace, a
DEX, and an on-chain name service, sharing one backend, one indexing layer and
one frontend. I designed and built it from the first commit and grew the
engineering team around it from solo to five-plus engineers.

Where each product runs: the NFT marketplace is live on XRPL and Coreum, with
Xahau on testnet. The DEX is on XRPL only.

## What I owned

- Smart contracts: Rust/CosmWasm and IBC on Coreum; protocol-level integration
  on XRPL (native objects rather than a VM).
- Backend services in TypeScript/NestJS: listings, auctions, royalties, order
  matching, name registration.
- Indexing and data sync with SubQL, so the frontend reads a queryable view of
  chain state instead of hitting nodes directly.
- CI/CD and infrastructure across Railway, Hetzner, Vercel and Cloudflare.
- Architecture, code-review standards and delivery across the contract, backend
  and frontend squads.

## Engineering problems worth noting

**Two very different chains under one product.** XRPL has native NFT and DEX
primitives but no general VM; Coreum runs CosmWasm. The same product feature
(say, a listing) maps to a protocol object on one chain and a contract call on
the other. The backend abstracts this behind a chain-agnostic service layer so
the frontend does not branch on chain type. Getting that abstraction right,
without leaking either chain's quirks, was most of the design work.

**Indexing as the source of truth for reads.** Marketplaces are read-heavy and
users expect instant, filterable views of listings and activity. Reading that
from nodes does not scale. SubQL projects index the relevant events and objects
into a queryable store; the API serves from there and treats the chain as the
write path only. The hard part is reconciliation: handling reorgs, missed
events and the gap between a transaction landing and the index catching up.

**On-chain name service.** Human-readable names mapped to accounts, with
registration, ownership and resolution. The registry-and-lifecycle shape of this
is the same shape as the `AssetRegistry` in this repo's EVM module: a record per
name, controlled status transitions, events designed so an indexer can rebuild
state from logs alone.

## Connection to the code here

The `AssetRegistry` lifecycle pattern and the event-design-for-indexing approach
in the EVM module come directly from this work. The marketplace taught me to
design events as the indexer's input from the start, not as an afterthought.
