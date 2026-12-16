import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { migrate } from './db/migrate.js';

/**
 * Integration tests against a real PostgreSQL. CI provides one as a service;
 * locally, point TEST_DATABASE_URL at a throwaway database.
 */
const url = process.env.TEST_DATABASE_URL ?? 'postgres://neoerp:neoerp@localhost:5432/neoerp_test';

let pool: pg.Pool;
let app: FastifyInstance;
let companyId: string;
const ids: Record<string, string> = {};

beforeAll(async () => {
  pool = new pg.Pool({ connectionString: url });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool);
  app = await buildApp(pool);
  const res = await app.inject({
    method: 'POST',
    url: '/companies',
    payload: { name: 'Test Traders Pvt Ltd', booksFrom: '2026-04-01' },
  });
  companyId = res.json().id;
  for (const [key, name, group, openingBalance] of [
    ['cash', 'Cash', 'Cash-in-Hand', '50000'],
    ['capital', 'Capital', 'Capital Account', '-50000'],
    ['acme', 'Acme Traders', 'Sundry Debtors', '0'],
    ['sales', 'Sales', 'Sales Accounts', '0'],
    ['cgst', 'Output CGST', 'Duties & Taxes', '0'],
    ['sgst', 'Output SGST', 'Duties & Taxes', '0'],
  ] as const) {
    const r = await app.inject({
      method: 'POST',
      url: `/companies/${companyId}/ledgers`,
      payload: { name, group, openingBalance },
    });
    expect(r.statusCode).toBe(201);
    ids[key] = r.json().id;
  }
});

afterAll(async () => {
  await app?.close();
  await pool?.end();
});

const sale = () => ({
  type: 'Sales',
  date: '2026-12-16',
  number: 'S/1',
  narration: 'First sale',
  lines: [
    { ledgerId: ids.acme, amount: '1180' },
    { ledgerId: ids.sales, amount: '-1000' },
    { ledgerId: ids.cgst, amount: '-90' },
    { ledgerId: ids.sgst, amount: '-90' },
  ],
});

describe('API', () => {
  it('seeds the 28 Tally groups for a new company', async () => {
    const r = await app.inject(`/companies/${companyId}/groups`);
    expect(r.json()).toHaveLength(28);
  });

  it('posts a balanced voucher and reflects it in the trial balance', async () => {
    const r = await app.inject({
      method: 'POST',
      url: `/companies/${companyId}/vouchers`,
      payload: sale(),
    });
    expect(r.statusCode).toBe(201);
    const tb = (await app.inject(`/companies/${companyId}/reports/trial-balance`)).json();
    expect(tb.totalDebit).toBe(tb.totalCredit);
    expect(tb.totalDebit).toBe('51180.00');
  });

  it('rejects an unbalanced voucher with 422 and writes nothing', async () => {
    const bad = { ...sale(), number: 'S/2', lines: sale().lines.slice(0, 2) };
    const r = await app.inject({
      method: 'POST',
      url: `/companies/${companyId}/vouchers`,
      payload: bad,
    });
    expect(r.statusCode).toBe(422);
    expect(r.json().details.map((d: { code: string }) => d.code)).toContain('unbalanced');
    const all = (await app.inject(`/companies/${companyId}/vouchers`)).json();
    expect(all).toHaveLength(1);
  });

  it('rejects a duplicate voucher number with 409', async () => {
    const r = await app.inject({
      method: 'POST',
      url: `/companies/${companyId}/vouchers`,
      payload: sale(),
    });
    expect(r.statusCode).toBe(409);
  });

  it('database refuses unbalanced lines even if the app is bypassed', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const v = await client.query(
        `INSERT INTO voucher (company_id, voucher_type, voucher_date, number) VALUES ($1,'Journal','2026-12-16','J/raw') RETURNING id`,
        [companyId],
      );
      await client.query(
        'INSERT INTO voucher_line (voucher_id, line_no, ledger_id, amount) VALUES ($1, 1, $2, 10)',
        [v.rows[0].id, ids.cash],
      );
      await expect(client.query('COMMIT')).rejects.toThrow(/unbalanced/);
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  });

  it('records an append-only audit trail', async () => {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS n FROM audit_event WHERE table_name = 'voucher_line'`,
    );
    expect(rows[0].n).toBe(4);
    await expect(pool.query('DELETE FROM audit_event')).rejects.toThrow(/append-only/);
  });

  it('publishes domain events for other modules and AI features', async () => {
    const events = (await app.inject(`/companies/${companyId}/events`)).json();
    expect(events.map((e: { type: string }) => e.type)).toEqual(
      expect.arrayContaining(['company.created', 'ledger.created', 'voucher.posted']),
    );
  });

  it('exports vouchers to Tally XML', async () => {
    const r = await app.inject(
      `/companies/${companyId}/export/tally/vouchers.xml?company=Test%20Traders%20Pvt%20Ltd`,
    );
    expect(r.headers['content-type']).toContain('application/xml');
    expect(r.body).toContain('<VOUCHERNUMBER>S/1</VOUCHERNUMBER>');
    expect(r.body).toContain('<AMOUNT>-1180.00</AMOUNT>');
  });

  it('serves the OpenAPI spec', async () => {
    const r = await app.inject('/docs/json');
    expect(r.json().paths).toHaveProperty('/companies/{companyId}/vouchers');
  });
});

describe('API path prefix', () => {
  it('answers the same routes under /api for the bundled web app', async () => {
    const r = await app.inject('/api/health');
    expect(r.json()).toEqual({ ok: true });
  });
});
