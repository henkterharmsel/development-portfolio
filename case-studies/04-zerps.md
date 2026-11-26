# Zerps: social trading on the XRP Ledger

Company: onXRP GmbH. Role: lead engineer. Period: 2026 to present. zerps.app

## What it is

A social trading app for the XRP Ledger. Every post in the feed is a trade that
settled on the ledger, tied to the profile of the trader who made it. Users
trade XRPL tokens, follow other traders and track their own portfolio and
orders. Zerps is self-custodial: it is an interface and never holds user funds.
It runs as a mobile app, a web app, a browser trading desk (trade.zerps.app) and
inside the Xaman wallet.

## My part

The product started with its founder, who also built much of the early
frontend. I made the main architecture decisions and now build most of the
platform:

- The API (Next.js on Vercel): building and submitting XRPL transactions, order
  handling, feed and profile data. Postgres through Drizzle with hand-written
  SQL migrations; Valkey for caching and rate limits.
- The React Native/Expo mobile app, including wallet management and signing
  flows.
- The browser trading desk, which pairs with the wallet of the user.
- Market data: a dedicated service that follows the ledger, stores trade
  history in QuestDB and indexes wallet history into ClickHouse.
- Realtime updates through a Cloudflare Worker with Durable Objects.
- CI checks and release tooling for the mobile app.

I develop with AI coding agents inside a plan-and-review workflow: work is
planned in reviewable steps, and architecture decisions go into a numbered
decision log that both people and agents work from.

## Engineering problems worth noting

**Self-custody without a fragile user experience.** The backend builds and
validates transactions but cannot sign them. Every action is signed on the
user's device or in Xaman, so each flow has to handle the gap between "built"
and "settled": a refused signature, a changed fee, a transaction that fails
validation. When network fees spike, for example, the app asks whether to
continue and resends with the agreed amount instead of silently paying more.

**Ledger reserves as user-facing errors.** The XRP Ledger locks a reserve for
every object an account owns, such as trust lines and open offers. A refused
order often comes down to a reserve, and the app has to name the right one, or
the user cannot fix it.

**Market data apart from the transactional store.** Trade history and
per-wallet history across the whole ledger is a different workload from
accounts and orders. It runs in its own service, with a time-series store for
trades and a column store for wallet history, and the API queries it through a
narrow interface. Coverage is explicit: for every account the service reports
from which ledger, and from which date, its history is complete.

**Proof of wallet ownership.** Actions from the web wallet are bound to a
challenge issued by the server, and the signed memo has to match that challenge
exactly. Anything looser lets a signature be replayed for a different action.

## Connection to the code here

The SIWE nonce handling and the indexed read model in
[dapp/vault-dashboard](../dapp/vault-dashboard/) follow the same principles:
bind every signature to a server-issued challenge, and serve reads from an
index rather than from the chain.
