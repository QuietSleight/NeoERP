# NeoERP

A keyboard-first ERP for an Indian GST-registered business, built to replace Tally while keeping
Tally's way of working: Gateway menu, function-key voucher entry, drill-down reports. NeoERP is
fully independent software. Tally is only an optional export target so the CA can keep auditing
in Tally.

Plan and feature list: see the project's development plan and feature list docs.

## What works in this first iteration

- Company setup with Tally's 28 standard account groups
- Ledger masters with Dr / Cr opening balances (create inline from voucher entry with Alt+C)
- All eight accounting vouchers (F4 Contra … F9 Purchase, F10 Credit Note, Ctrl+F10 Debit Note),
  entered fully from the keyboard; Enter moves to the next field, the balancing amount is pre-filled
- Day Book, Trial Balance, ledger report with running balance, voucher view; Enter drills down,
  Esc goes back, `/` filters any list
- Gateway dashboard: cash and bank, receivables, payables, sales
- Search anything with Ctrl+K
- Tally XML export of masters and vouchers with stable IDs (re-import alters, does not duplicate)
- Audit trail written by database triggers, append-only (Companies (Accounts) Rules)
- Domain event log (`/companies/:id/events`) for integrations and future AI features
- OpenAPI docs at `/docs`

## Layout

| Path              | What                                                                  |
| ----------------- | --------------------------------------------------------------------- |
| `packages/ledger` | Money in paise, account groups, voucher rules, trial balance. No I/O. |
| `packages/tally`  | Tally XML export                                                      |
| `apps/api`        | Fastify + PostgreSQL API, SQL migrations, audit triggers              |
| `apps/web`        | React + Mantine app                                                   |

## Run it locally

Needs Node 22, pnpm 10 and PostgreSQL 16 or later.

```bash
pnpm install
createdb neoerp
DATABASE_URL=postgres://localhost/neoerp pnpm --filter @neoerp/api dev   # API on :3000, migrates on start
pnpm --filter @neoerp/web dev                                              # UI on :5173
```

## Run it with Docker (cloud or office server)

```bash
DB_PASSWORD=choose-one docker compose up -d
# open http://<server>:3000
```

## Tests

```bash
pnpm turbo run lint typecheck test       # unit, property-based and integration tests
pnpm --filter @neoerp/web e2e            # keyboard-only browser tests (Playwright)
```

Integration tests use `TEST_DATABASE_URL` (default `postgres://neoerp:neoerp@localhost:5432/neoerp_test`)
and wipe that database. End-to-end tests use `E2E_DATABASE_URL`.
Locally you can run Playwright against an installed Chrome with `PW_CHANNEL=chrome`.
