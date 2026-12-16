# NeoERP working rules

- Money is integer paise (`bigint`) in code and `NUMERIC(18,2)` in the database. Never use JS numbers for amounts.
- Every write to the books goes through `apps/api/src/services/books.ts`, inside one transaction, and emits a `domain_event`.
- Positive amount = Debit, negative = Credit, everywhere except Tally XML (the exporter flips the sign).
- The audit trail is written by database triggers. Never add code paths that disable or bypass them.
- Keyboard first: any new screen must be fully usable without a mouse; register its keys in `apps/web/src/lib/shortcuts.ts`.
- Use original NeoERP styling. Do not copy Tally's name, logos or visual branding.
- Run `pnpm turbo run lint typecheck test` before pushing; add a Playwright test for new keyboard flows.
