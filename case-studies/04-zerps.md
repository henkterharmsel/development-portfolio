# Zerps: social trading on the XRP Ledger

Company: onXRP GmbH. Role: lead engineer. Period: 2026 to present.
[zerps.app](https://zerps.app) |
[Google Play](https://play.google.com/store/apps/details?id=zerps.app)

## What it is

A social trading app for the XRP Ledger. Every post in the feed is a trade that
settled on the ledger, tied to the profile of the trader who made it. Users
trade XRPL tokens, follow other traders and track their own portfolio and
orders. Zerps is self-custodial: it is an interface and never holds user funds.
It runs as a mobile app, a web app, a browser trading desk (trade.zerps.app) and
inside the Xaman wallet.

## My part

The product started with its founder, who also built much of the early
frontend. I joined early in development and have made most of the key technical
decisions since. I've also built much of the platform myself:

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
decision log that both people and agents work from. How that works is described
in [How I use coding agents](06-agentic-development-kit.md).

## Engineering decisions worth noting

### Self-custody without a fragile user experience

The backend builds and validates transactions but cannot sign them. Every action
is signed on the user's device or in Xaman, so each flow has to handle the gap
between "built" and "settled": a refused signature, a changed fee, a transaction
that fails validation. When network fees spike, for example, the app asks
whether to continue and resends with the agreed amount instead of silently
paying more.

The price of self-custody is that nobody can correct a trade afterwards. That's
why the app shows the fee, the price impact and the minimum amount received
before someone signs.

### Ledger reserves as user-facing errors

The XRP Ledger locks a reserve for every object an account owns, such as trust
lines and open offers. A refused order often comes down to a reserve, and the
app has to name the right one, or the user cannot fix it.

### Market data apart from the transactional store

Trade history and per-wallet history across the whole ledger is a different
workload from accounts and orders. It runs in its own service, with a
time-series store for trades and a column store for wallet history, and the API
queries it through a narrow interface. That means more infrastructure to run,
but a heavy history query doesn't compete with someone placing an order.
Coverage is explicit: for every account the service reports from which ledger,
and from which date, its history is complete.

### Testing against real ledger transactions

A trade on the XRP Ledger can go through an order book, a liquidity pool, or
both, and the result has to be read from the transaction's metadata. Made-up
test data would mostly confirm my own assumptions about that metadata. So the
tests use captured public transactions, each stored with the trade it should
decode to. If a change to the decoder alters one of those results, the test
fails, and updating the expected result has to be a deliberate decision.

### When the app doesn't know its own state

The mobile app refreshes the screen in front when someone comes back to it.
During the upgrade to React Native 0.88, TypeScript showed that the app state
could also be null or undefined. We could have cast the types to get rid of the
errors. Instead, the check now accepts an unknown state and never treats it as a
return: only a change from a known background state to active counts. It's a
small thing, but it keeps "we don't know" from turning into "the user came
back".

### Proof of wallet ownership

Actions from the web wallet are bound to a challenge issued by the server, and
the signed memo has to match that challenge exactly. Anything looser lets a
signature be replayed for a different action.

## Connection to the code here

The SIWE nonce handling and the indexed read model in
[dapp/vault-dashboard](../dapp/vault-dashboard/) follow the same principles:
bind every signature to a server-issued challenge, and serve reads from an
index rather than from the chain.
