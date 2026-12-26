# CyclingOracle: fantasy cycling game

Client project for CyclingOracle. Role: lead developer.
Period: 2026 to present. [fantasy.cyclingoracle.com](https://fantasy.cyclingoracle.com)

## What it is

A fantasy game around the Grand Tours (Giro d'Italia, Tour de France and Vuelta
a España). Players pick a team of riders within the rules of the game and score
points from stage results and classifications. It runs as a web app and a
mobile app.

The game builds on the client's own cycling data: riders, teams and prices come
from the CyclingOracle data API. The product work is turning that into a game
people can play during a three-week race, on the web and on their phone.

## My part

Another developer set up the project in early 2026. I joined in April 2026,
have done most of the development since, and lead it now:

- The web app in Next.js: game flows, team management, accounts and
  dashboards.
- The API in Hono and tRPC, shared by web and mobile.
- The mobile app, which packages that same frontend with Capacitor, with push
  notifications through Firebase Cloud Messaging.
- Race data ingestion: services that collect race, stage and result data, and
  the sync with the CyclingOracle data API.
- Background processing with BullMQ: schedules per race, live updates during
  stages and scoring after each stage.
- Postgres through Prisma, Redis, CI in GitHub Actions, and deployment.

## Engineering decisions worth noting

### One frontend and one typed API for web and mobile

The mobile app uses Capacitor to package the same frontend we use on the web.
Both use a shared, strongly typed tRPC API, which means that incompatible
changes to the API can be caught during development rather than after release.

The practical benefit is that a screen or a game flow is built and maintained
once. There's no second frontend that has to catch up when the rules of the game
change. What remains specific to mobile is mostly what the phone adds, such as
push notifications.

The types don't catch everything. They don't check the data that comes in while
the app is running, and someone can still have an older version of the app on
their phone. Changes to the API still have to take that into account.

### Scoring that fails per game, not for everyone

Several games run on the same race. After a stage, the job scores each game on
its own. If one game has a problem, the others still get their results, and the
job reports the failure at the end so it doesn't go unnoticed. For players this
means that a mistake in one game's setup doesn't leave everyone else waiting for
their points.

### Game rules that don't know about the database

Game rules change between races. Use cases and domain rules live in a core
package that only knows ports; the database, queues and external data sources
are adapters in an infrastructure package, wired together through a DI
container. Rules can be tested without a database, and a data source can be
replaced without touching game logic.

### Scoring weights as data

Stage results and classifications count with different weights per race. The
weights are stored per race in a game, not hard-coded in the scoring logic.

## Connection to the code here

[dapp/vault-dashboard](../dapp/vault-dashboard/) uses the same monorepo layout
as this project: Turborepo, Next.js, Hono and tRPC, Prisma, and clean
architecture packages for core, infrastructure, database and dependency
injection. It was written separately and contains no code from the game.
