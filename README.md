# Money Shredder

A sports-betting demo app built on top of **OnDB** — an on-chain database layer backed by [Celestia](https://celestia.org). Every bet slip is written permanently to the Celestia data availability layer via the [x402 payment protocol](https://x402.org). Your money is, ceremonially, shredded.

## What it demonstrates

- Writing records on-chain with `db.store()` + x402 USDC payment gating (EIP-712 `TransferWithAuthorization`)
- Server-side queries, aggregations, and cross-collection joins using the **OnDB QueryBuilder** / **Scepter** engine
- Wallet auth via [Privy](https://privy.io) with request signing middleware
- Full tRPC API layer in a Next.js 16 T3 app

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Browser (React)                         │
│                                                                 │
│  SportsList ──► EventsTable ──► BetSlip ──► PaymentGateDialog   │
│                                    │                            │
│          StatsPanel ◄── MyTickets  │                            │
│                                    │ tRPC mutations / queries   │
└────────────────────────────────────┼────────────────────────────┘
                                     │
┌────────────────────────────────────▼────────────────────────────┐
│                       Next.js Server (tRPC)                     │
│                                                                 │
│  routers/                                                       │
│    sports.ts   — events, odds (QueryBuilder + serverJoin)       │
│    tickets.ts  — bet submission (db.store + x402), history,     │
│                  aggregates (runAggregate, groupBy)             │
│    admin.ts    — setup, seed, materialized view management      │
│                                                                 │
│  server/                                                        │
│    db.ts       — singleton OnDB client                          │
│    poller.ts   — The Odds API → db.store() ingestion pipeline   │
│    odds-api.ts — The Odds API HTTP client                       │
│                                                                 │
│  api/poll      — POST endpoint (cron-triggered in production)   │
└──────────────────────────┬──────────────────────────────────────┘
                           │ @onchaindb/sdk
┌──────────────────────────▼──────────────────────────────────────┐
│                       OnDB Broker                               │
│                 (Scepter query engine, x402)                    │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                    Celestia DA layer                            │
└─────────────────────────────────────────────────────────────────┘
```

---

## OnDB Collections

| Collection | Description |
|------------|-------------|
| `sports`   | Static sport metadata (key, group, title). Seeded once. |
| `events`   | Upcoming match events polled from The Odds API. |
| `odds`     | Bookmaker odds per event × market. Refreshed on each poll. |
| `tickets`  | Bet slips. One record per slip, written on-chain. x402-gated. |

---

## Key Flows

### 1. Odds polling

```
POST /api/poll (Bearer CRON_SECRET)
  └── runPollCycle()
        ├── OddsApiClient.getOdds(sport)         ← The Odds API
        ├── db.store({ collection: "events", data: [...] })
        └── db.store({ collection: "odds",   data: [...] })
```

The poller runs per sport in sequence (to respect rate limits). In production, trigger it via a cron service (Vercel Cron, GitHub Actions, etc.).

### 2. Bet slip submission (x402 two-phase flow)

```
Phase 1 — probe
  BetSlip → tRPC tickets.submit (no payment field)
    └── db.store({ collection: "tickets", data: [slip] })
          └── 402 Payment Required ← broker
                └── { needsPayment: true, paymentRequired: X402PaymentRequiredResponse }

Phase 2 — user signs
  PaymentGateDialog receives paymentRequired via pub/sub (payment-gate.ts)
    └── Privy wallet signs EIP-712 TransferWithAuthorization
          └── { signature, authorization: { from, to, value, validAfter, validBefore, nonce }, network }

Phase 3 — retry with signed auth
  BetSlip → tRPC tickets.submit (payment field present)
    └── db.store({ collection: "tickets", data: [slip] }, paymentCallback)
          └── paymentCallback immediately returns X402FacilitatorPaymentResult
                └── SDK builds X-PAYMENT header and retries the store
                      └── broker verifies + writes to Celestia → { transaction_hash, block_height }
```

The signed authorization follows the **ERC-3009** standard. `validAfter` / `validBefore` are Unix epoch timestamps encoded as **decimal strings** (required by the Rust facilitator).

### 3. Querying tickets

The `tickets.list` endpoint uses the **Scepter QueryBuilder** for server-side filtering, sorting, and pagination:

```ts
db.queryBuilder()
  .collection("tickets")
  .whereField("wallet_address").equals(ctx.walletAddress)
  .whereField("status").equals(input.status)   // optional
  .sortBy("submitted_at", "desc")
  .limit(input.limit)
  .offset(input.offset)
  .execute()
```

The `tickets.stats` endpoint runs two aggregate queries in separate round-trips:

```ts
// Global aggregates (count, sum, avg, max)
db.queryBuilder().collection("tickets")
  .whereField("wallet_address").equals(addr)
  .runAggregate({ total_bets: { "$count": "*" }, total_staked: { "$sum": "stake" }, ... })

// Per-status breakdown
db.queryBuilder().collection("tickets")
  .whereField("wallet_address").equals(addr)
  .groupBy("status")
  .run({ count: { "$count": "*" }, total_staked: { "$sum": "stake" } })
```

### 4. Events with joined odds

`sports.listEvents` performs a **server-side join** — the broker resolves the join and returns events with their odds in a single HTTP request:

```ts
db.queryBuilder()
  .collection("events")
  .whereField("status").equals("upcoming")
  .serverJoin("odds", "odds", {
    select: {},
    find: { event_id: { is: "$data.id" } }
  })
  .sortBy("commence_time", "asc")
  .execute()
```

---

## Wallet auth

Wallet auth uses Privy. The tRPC context reads a request-signer registered via `lib/auth/request-signer.ts` and exposes `ctx.walletAddress` to all procedures. Write operations (bet submission) require a connected wallet — enforced by the `walletRequired` middleware in `tickets.ts`.

---

## Environment variables

```env
# OnDB
ONDB_ENDPOINT=http://localhost:9092
ONDB_APP_KEY=your-app-write-key
ONDB_APP_ID=your-app-id

# The Odds API — https://the-odds-api.com
ODDS_API_KEY=your-odds-api-key

# Privy — https://console.privy.io
NEXT_PUBLIC_PRIVY_APP_ID=your-privy-app-id

# Optional: protect the /api/poll endpoint in production
CRON_SECRET=your-cron-secret
```

---

## Getting started

```bash
pnpm install

# Copy and fill in env vars
cp .env.example .env

# Set up OnDB collections + materialized view
pnpm setup

# Seed static sports list
pnpm seed:sports

# Trigger initial odds poll
curl -X POST http://localhost:3000/api/poll

# Start dev server
pnpm dev
```

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router) |
| API | tRPC 11 + TanStack Query 5 |
| On-chain DB | OnDB / Celestia via `@onchaindb/sdk` |
| Wallet | Privy (`@privy-io/react-auth`) |
| Payments | x402 protocol (ERC-3009 EIP-712 + USDC facilitator) |
| Odds data | The Odds API |
| Styling | Tailwind CSS 4 |
| Runtime types | Zod |
| Linting | Biome |
