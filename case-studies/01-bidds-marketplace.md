# Bidds: NFT marketplace, launchpad and DEX

Company: onXRP GmbH (Switzerland), which also builds Lendore and Zerps. Bidds
was previously called onXRP. Role: CTO. Period: 2022 to present.
[bidds.com](https://www.bidds.com)

Scale: at its peak, between 2022 and 2024, the marketplace had roughly 40K users
and roughly $30M in cumulative trading volume. These are approximate figures for
that period, not current numbers.

## What it is

A multi-chain platform: an NFT marketplace with a launchpad on the XRP Ledger,
Xahau and TX (formerly Coreum), a DEX for XRPL tokens, and an on-chain name
service. The products share backend services, an indexing layer and frontend
code.

## My part

Bidds is a team codebase that several developers have worked on over the years,
and my role changed along the way.

**With a team.** I worked with the founder and a small team on what to build,
led the other developers and wrote key parts myself. That included technical
direction, code reviews and the release process.

**On my own.** Since 2025 I've been the only developer on the marketplace. I
maintain it and keep building on it, including its Xahau support. Recent DEX
work includes the platform fee, which the API calculates and enforces as an XRPL
batch transaction.

Across both periods I worked on:

- Smart contracts: the Rust/CosmWasm marketplace contracts and IBC work on TX;
  protocol-level integration on XRPL and Xahau (native ledger objects rather
  than a VM).
- Backend services in TypeScript (AdonisJS for the marketplace API, NestJS for
  the DEX API): listings, auctions, royalties, order matching, name
  registration.
- Indexing and data sync: SubQuery projects for TX and a dedicated ledger sync
  job for XRPL and Xahau, so the frontend reads a queryable view of chain state
  instead of hitting nodes directly.
- CI/CD and infrastructure across Railway, Hetzner, Vercel and Cloudflare.

## Engineering decisions worth noting

### Two very different chains under one product

XRPL has native NFT and DEX primitives but no general VM; TX runs CosmWasm. The
same product feature (say, a listing) maps to a protocol object on one chain and
a contract call on the other. All chains share one backend, so the differences
have to be handled there without one chain's quirks ending up in the code for
another. Keeping that code modular paid off: adding TX, and later Xahau, was
easier than I had expected.

### Indexing as the source of truth for reads

Marketplaces are read-heavy and users expect instant, filterable views of
listings and activity. Reading that from nodes does not scale. The API serves
from an indexed store and treats the chain as the write path only.

For TX we could use SubQuery. For the XRP Ledger we had no ready-made indexer
that did what we needed at the time, so we built the sync job ourselves. The
hard part was keeping it current while dealing with rate limits, nodes that
weren't available and the order of transactions.

### Metadata that could still be corrected

XRPL NFTs point to their metadata, and at the time that reference couldn't be
changed after minting. We chose a base address linked to the issuer combined
with the token's identifier, instead of a fixed reference per NFT. That let us
fix real metadata problems by uploading a corrected version. The trade-off is
that buyers get less of a guarantee that metadata will never change. It was a
reasonable choice with the options we had then, but I would approach it
differently today.

### Helping someone without taking over

When a colleague worked on a chain integration, I helped them understand how the
sync job worked and how to check that a change didn't break anything else. I
could sometimes have fixed a problem faster on my own, but then they wouldn't
have learned how to handle it. So depending on how complicated it was, I
explained the direction, or shared my screen and wrote a small part to show the
approach. Then I let them take it from there and reviewed the code along the
way.

### On-chain name service

Human-readable names mapped to accounts, with registration, ownership and
resolution. The registry-and-lifecycle shape of this is the same shape as the
`AssetRegistry` in this repo's EVM module: a record per name, controlled status
transitions, events designed so an indexer can rebuild state from logs alone.

## Connection to the code here

The `AssetRegistry` lifecycle pattern and the event-design-for-indexing approach
in the [EVM module](../evm/tokenized-asset-vault/) come directly from this work.
The marketplace taught me to design events as the indexer's input from the
start, not as an afterthought.
