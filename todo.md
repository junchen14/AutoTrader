# Alpaca AI Trader - Project TODO

## Core Infrastructure
- [x] Database schema: alpacaCredentials, strategies, strategyOrders, strategyExecutions, equitySnapshots
- [x] Encryption helpers for storing Alpaca API keys at rest
- [x] Alpaca REST client (account, positions, orders, quotes, bars)
- [x] Indicator calculations (price, SMA, EMA, RSI, % change)
- [x] LLM-powered natural-language → structured strategy rule converter
- [x] Heartbeat-based scheduled execution engine (every minute)
- [x] Equity snapshot job (every 15 min during market hours)

## Backend (tRPC routers)
- [x] auth (existing) + me
- [x] settings: get/save/test Alpaca credentials
- [x] strategies: list, create (NL → rule via LLM), toggle status, delete, get logs
- [x] account: equity, buying power, positions, today's PnL
- [x] orders: list with strategy join
- [x] equity: time-series for chart
- [x] Scheduled handler: /api/scheduled/runStrategies
- [x] Scheduled handler: /api/scheduled/snapshotEquity

## Frontend (dark theme, sidebar nav)
- [x] Global dark theme + professional trading-platform palette (orange accent)
- [x] DashboardLayout with sidebar: Dashboard, Strategies, Orders, Settings
- [x] Home/Landing for unauthenticated users with login CTA
- [x] Dashboard page: equity, buying power, today PnL, positions table, equity curve (Recharts)
- [x] Strategies page: list with active/paused/stopped status, enable/disable toggle, delete
- [x] New Strategy dialog: textarea for natural-language idea + LLM preview of structured rule
- [x] Strategy detail/log: per-strategy execution feed
- [x] Orders page: status, fill price, timestamp, strategy name
- [x] Settings page: Alpaca API key + secret form (encrypted store), connection test

## Quality
- [x] Vitest tests for: encryption roundtrip, indicator calculations, rule evaluator, LLM rule schema
- [x] webdev_check_status passes
- [x] Save final checkpoint and deliver

## Bug Fixes
- [x] Fix strategy creation failing when LLM returns quantity=0: default to 1, accept integer >=1, update tests

## Feature: Show stocks + options properly
- [x] Add OCC option symbol parser (e.g. AAPL250620C00200000 -> underlying/expiry/type/strike)
- [x] Backend: split Alpaca positions into `stocks` and `options` arrays; harden error handling so account info still loads if one call fails
- [x] Dashboard UI: separate "Stock positions" and "Options positions" cards with relevant columns; add refresh + surface errors
- [x] Vitest for the option symbol parser

## Feature: Honest order lifecycle + market hours
- [x] Alpaca client: add getClock() and getOrder(id)
- [x] Add `extended_hours` parameter to placeOrder; use limit order when extended (Alpaca rejects market orders outside RTH)
- [x] Backend: when listing strategy orders, sync each open order's latest status/fill from Alpaca and persist
- [x] Strategy engine: skip if market closed and strategy.extendedHours != true; respect extended_hours when placing
- [x] Schema: add `extendedHours` boolean field on strategies (default false)
- [x] Dashboard: basic market status banner (Open / Closed + next open time)
- [x] Dashboard: full session labeling (Pre-market 4:00-9:30 ET, Open, After-hours 16:00-20:00 ET, Closed)
- [x] Orders page: backend live-syncs accepted->filled on read
- [x] Orders page: add Refresh button + auto refetch every 30s + display synced status/fill
- [x] Strategy create UI: add "Allow extended hours" toggle

## Ops
- [ ] Push project to https://github.com/junchen14/AutoTrader.git
