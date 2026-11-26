# Bidds: NFT marketplace, launchpad and DEX

Company: onXRP GmbH (Switzerland), which also builds Lendore and Zerps. Bidds
was previously called onXRP. Role: CTO. Period: 2022 to present.

Scale: at its peak, between 2022 and 2024, the marketplace had roughly 40K users
and roughly $30M in cumulative trading volume. These are approximate figures for
that period, not current numbers.

## What it is

A multi-chain platform: an NFT marketplace with a launchpad on the XRP Ledger,
Xahau and TX (formerly Coreum), a DEX for XRPL tokens, and an on-chain name
service. The products share backend services, an indexing layer and frontend
code.

## What I worked on

Bidds is a team codebase that several developers have worked on over the years.
My part:

- Architecture and engineering lead across contracts, backend and frontend:
  technical direction, code review standards and the release process.
- Smart contracts: the Rust/CosmWasm marketplace contracts and IBC work on TX;
  protocol-level integration on XRPL and Xahau (native ledger objects rather
  than a VM).
- Backend services in TypeScript (AdonisJS for the marketplace API, NestJS for
  the DEX API): listings, auctions, royalties, order matching, name
  registration.
- Indexing and data sync: SubQuery projects for TX and a dedicated ledger sync
  job for XRPL and Xahau, so the frontend reads a queryable view of chain state
  instead of hitting nodes directly.
- I have developed the marketplace since 2022, when it still ran as onXRP on
  onxrp.com. Since 2025 I have been its only developer, including its Xahau
  support. Recent DEX work includes the platform fee, which the API
  calculates and enforces as an XRPL batch transaction.
- CI/CD and infrastructure across Railway, Hetzner, Vercel and Cloudflare.

## Engineering problems worth noting

**Two very different chains under one product.** XRPL has native NFT and DEX
primitives but no general VM; TX runs CosmWasm. The same product feature
(say, a listing) maps to a protocol object on one chain and a contract call on
the other. The backend abstracts this behind a chain-agnostic service layer so
the frontend does not branch on chain type. Getting that abstraction right,
without leaking either chain's quirks, was most of the design work.

**Indexing as the source of truth for reads.** Marketplaces are read-heavy and
users expect instant, filterable views of listings and activity. Reading that
from nodes does not scale. SubQuery projects and the ledger sync job index the relevant events and objects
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
