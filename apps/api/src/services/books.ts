import type pg from 'pg';
import {
  DEFAULT_GROUPS,
  parseRupees,
  toDecimalString,
  trialBalance,
  validateVoucher,
  type Ledger,
  type Voucher,
  type VoucherError,
  type VoucherType,
} from '@neoerp/ledger';
import { inTransaction } from '../db/pool.js';

export class VoucherRejected extends Error {
  constructor(public readonly errors: VoucherError[]) {
    super(errors.map((e) => e.message).join('; '));
  }
}

export interface PostVoucherInput {
  type: VoucherType;
  date: string;
  number: string;
  narration?: string;
  /** Amounts as rupee strings, positive = Dr, negative = Cr. */
  lines: { ledgerId: string; amount: string }[];
}

/**
 * Books service: the single place that writes to the ledger. The HTTP API,
 * the web app and any future AI agent all go through these methods, so the
 * same validation, audit trail and domain events apply to every caller.
 */
export class Books {
  constructor(private readonly pool: pg.Pool) {}

  async createCompany(name: string, booksFrom: string): Promise<string> {
    return inTransaction(this.pool, async (db) => {
      const { rows } = await db.query<{ id: string }>(
        'INSERT INTO company (name, books_from) VALUES ($1, $2) RETURNING id',
        [name, booksFrom],
      );
      const companyId = rows[0]!.id;
      const ids = new Map<string, string>();
      for (const g of DEFAULT_GROUPS) {
        const res = await db.query<{ id: string }>(
          `INSERT INTO account_group (company_id, name, parent_id, nature, affects_gross_profit)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [companyId, g.name, g.parent ? ids.get(g.parent) : null, g.nature, g.affectsGrossProfit],
        );
        ids.set(g.name, res.rows[0]!.id);
      }
      await this.emit(db, companyId, 'company.created', companyId, { name });
      return companyId;
    });
  }

  async listGroups(companyId: string) {
    const { rows } = await this.pool.query(
      `SELECT g.id, g.name, p.name AS parent, g.nature, g.affects_gross_profit AS "affectsGrossProfit"
       FROM account_group g LEFT JOIN account_group p ON p.id = g.parent_id
       WHERE g.company_id = $1 ORDER BY g.name`,
      [companyId],
    );
    return rows;
  }

  async listLedgers(companyId: string): Promise<Ledger[]> {
    const { rows } = await this.pool.query<{
      id: string;
      name: string;
      group: string;
      opening: string;
    }>(
      `SELECT l.id, l.name, g.name AS group, l.opening_balance AS opening
       FROM ledger l JOIN account_group g ON g.id = l.group_id
       WHERE l.company_id = $1 ORDER BY l.name`,
      [companyId],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      group: r.group,
      openingBalance: parseRupees(r.opening),
    }));
  }

  async createLedger(
    companyId: string,
    input: { name: string; group: string; openingBalance?: string },
  ): Promise<string> {
    return inTransaction(this.pool, async (db) => {
      const g = await db.query<{ id: string }>(
        'SELECT id FROM account_group WHERE company_id = $1 AND name = $2',
        [companyId, input.group],
      );
      if (!g.rows[0]) throw new Error(`Unknown group "${input.group}"`);
      const opening = toDecimalString(parseRupees(input.openingBalance ?? '0'));
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO ledger (company_id, name, group_id, opening_balance)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [companyId, input.name, g.rows[0].id, opening],
      );
      const id = rows[0]!.id;
      await this.emit(db, companyId, 'ledger.created', id, {
        name: input.name,
        group: input.group,
      });
      return id;
    });
  }

  async postVoucher(companyId: string, input: PostVoucherInput): Promise<string> {
    const ledgers = new Map((await this.listLedgers(companyId)).map((l) => [l.id, l]));
    const draft: Voucher = {
      id: 'new',
      type: input.type,
      date: input.date,
      number: input.number,
      narration: input.narration,
      lines: input.lines.map((l) => ({ ledgerId: l.ledgerId, amount: parseRupees(l.amount) })),
    };
    const errors = validateVoucher(draft, ledgers);
    if (errors.length) throw new VoucherRejected(errors);

    return inTransaction(this.pool, async (db) => {
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO voucher (company_id, voucher_type, voucher_date, number, narration)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [companyId, draft.type, draft.date, draft.number, draft.narration ?? null],
      );
      const id = rows[0]!.id;
      for (const [i, line] of draft.lines.entries()) {
        await db.query(
          'INSERT INTO voucher_line (voucher_id, line_no, ledger_id, amount) VALUES ($1, $2, $3, $4)',
          [id, i + 1, line.ledgerId, toDecimalString(line.amount)],
        );
      }
      await this.emit(db, companyId, 'voucher.posted', id, {
        type: draft.type,
        date: draft.date,
        number: draft.number,
      });
      return id;
    });
  }

  async listVouchers(companyId: string, from?: string, to?: string): Promise<Voucher[]> {
    const { rows } = await this.pool.query<{
      id: string;
      type: VoucherType;
      date: string;
      number: string;
      narration: string | null;
      ledger_id: string;
      amount: string;
    }>(
      `SELECT v.id, v.voucher_type AS type, to_char(v.voucher_date, 'YYYY-MM-DD') AS date,
              v.number, v.narration, l.ledger_id, l.amount
       FROM voucher v JOIN voucher_line l ON l.voucher_id = v.id
       WHERE v.company_id = $1
         AND ($2::date IS NULL OR v.voucher_date >= $2::date)
         AND ($3::date IS NULL OR v.voucher_date <= $3::date)
       ORDER BY v.voucher_date, v.created_at, v.id, l.line_no`,
      [companyId, from ?? null, to ?? null],
    );
    const out = new Map<string, Voucher>();
    for (const r of rows) {
      let v = out.get(r.id);
      if (!v) {
        v = {
          id: r.id,
          type: r.type,
          date: r.date,
          number: r.number,
          ...(r.narration ? { narration: r.narration } : {}),
          lines: [],
        };
        out.set(r.id, v);
      }
      v.lines.push({ ledgerId: r.ledger_id, amount: parseRupees(r.amount) });
    }
    return [...out.values()];
  }

  async trialBalance(companyId: string, upTo?: string) {
    const [ledgers, vouchers] = await Promise.all([
      this.listLedgers(companyId),
      this.listVouchers(companyId, undefined, upTo),
    ]);
    return trialBalance(ledgers, vouchers);
  }

  async events(companyId: string, afterId = 0, limit = 100) {
    const { rows } = await this.pool.query(
      `SELECT id::int, at, type, entity_id AS "entityId", payload
       FROM domain_event WHERE company_id = $1 AND id > $2 ORDER BY id LIMIT $3`,
      [companyId, afterId, limit],
    );
    return rows;
  }

  private async emit(
    db: pg.PoolClient,
    companyId: string,
    type: string,
    entityId: string,
    payload: Record<string, unknown>,
  ) {
    await db.query(
      'INSERT INTO domain_event (company_id, type, entity_id, payload) VALUES ($1, $2, $3, $4)',
      [companyId, type, entityId, payload],
    );
  }
}
