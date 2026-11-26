# CyclingOracle: fantasy cycling game

Client project for CyclingOracle. Role: lead developer.
Period: 2026 to present. fantasy.cyclingoracle.com

## What it is

A fantasy game around the Grand Tours (Giro d'Italia, Tour de France and Vuelta
a España). Players pick a team of riders within the rules of the game and score
points from stage results and classifications. It runs as a web app and a
mobile app. This is my main non-blockchain product of the past year.

## My part

Another developer set up the project in early 2026. I joined in April 2026,
have done most of the development since, and lead it now:

- The web app in Next.js: game flows, team management, accounts and
  dashboards.
- The API in Hono and tRPC, shared by web and mobile.
- The Expo mobile app, with push notifications through Firebase Cloud
  Messaging.
- Race data ingestion: services that collect race, stage and result data, and
  a sync of riders, teams and prices from the CyclingOracle data API.
- Background processing with BullMQ: schedules per race, live updates during
  stages and scoring after each stage.
- Postgres through Prisma, Redis, CI in GitHub Actions, and deployment.

## Engineering problems worth noting

**Clean architecture in a product that changes during the season.** Game rules
change between races. Use cases and domain rules live in a core package that
only knows ports; the database, queues and external data sources are adapters
in an infrastructure package, wired together through a DI container. Rules can
be tested without a database, and a data source can be replaced without
touching game logic.

**Stage processing that fails per game, not globally.** Several games run on
the same race. Stage jobs process each game on its own and isolate failures, so
a problem in one game does not hold up results for the others.

**Scoring weights as data.** Stage results and classifications count with
different weights per race. The weights are stored per race in a game, not
hard-coded in the scoring logic.

## Connection to the code here

[dapp/vault-dashboard](../dapp/vault-dashboard/) uses the same monorepo layout
as this project: Turborepo, Next.js, Hono and tRPC, Prisma, and clean
architecture packages for core, infrastructure, database and dependency
injection.
