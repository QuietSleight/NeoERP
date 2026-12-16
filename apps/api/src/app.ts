import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { z } from 'zod';
import type pg from 'pg';
import { VOUCHER_TYPES, toDecimalString } from '@neoerp/ledger';
import { exportLedgers, exportVouchers } from '@neoerp/tally';
import { Books, VoucherRejected } from './services/books.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const amount = z.string().regex(/^-?[\d,]+(\.\d{1,2})?$/, 'Rupees with up to 2 decimals');
const companyParams = z.object({ companyId: z.string().uuid() });

/**
 * Every route is described by a Zod schema and published as OpenAPI at /docs.
 * The web app, outside integrations and future AI agents use this same API.
 */
export interface AppOptions {
  /** Folder with the built web app. When set, the API also serves the UI (single-container deploy). */
  webDist?: string;
}

export async function buildApp(pool: pg.Pool, opts: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test' || process.env.DEBUG_API === '1',
    // The web app calls /api/...; the routes themselves live at the root.
    rewriteUrl: (req) => (req.url?.startsWith('/api/') ? req.url.slice(4) : (req.url ?? '/')),
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(cors, { origin: true });
  await app.register(swagger, {
    openapi: { info: { title: 'NeoERP API', version: '0.1.0' } },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  const books = new Books(pool);

  app.setErrorHandler((error, _req, reply) => {
    const err = error as Error & { code?: string; validation?: unknown };
    if (err instanceof VoucherRejected) {
      return reply.status(422).send({ error: 'voucher_rejected', details: err.errors });
    }
    if (err.validation) {
      return reply.status(400).send({ error: 'bad_request', message: err.message });
    }
    const code = err.code;
    if (code === '23505')
      return reply.status(409).send({ error: 'duplicate', message: err.message });
    if (code === '23514')
      return reply.status(422).send({ error: 'unbalanced', message: err.message });
    if (err.message.startsWith('Unknown group')) {
      return reply.status(422).send({ error: 'unknown_group', message: err.message });
    }
    app.log.error(err);
    return reply.status(500).send({ error: 'internal' });
  });

  app.get('/health', async () => {
    await pool.query('SELECT 1');
    return { ok: true };
  });

  app.post(
    '/companies',
    { schema: { body: z.object({ name: z.string().min(1), booksFrom: isoDate }) } },
    async (req, reply) => {
      const id = await books.createCompany(req.body.name, req.body.booksFrom);
      return reply.status(201).send({ id });
    },
  );

  app.get('/companies/:companyId/groups', { schema: { params: companyParams } }, async (req) =>
    books.listGroups(req.params.companyId),
  );

  app.get('/companies/:companyId/ledgers', { schema: { params: companyParams } }, async (req) =>
    (await books.listLedgers(req.params.companyId)).map((l) => ({
      ...l,
      openingBalance: toDecimalString(l.openingBalance),
    })),
  );

  app.post(
    '/companies/:companyId/ledgers',
    {
      schema: {
        params: companyParams,
        body: z.object({
          name: z.string().min(1),
          group: z.string().min(1),
          openingBalance: amount.optional(),
        }),
      },
    },
    async (req, reply) => {
      const id = await books.createLedger(req.params.companyId, req.body);
      return reply.status(201).send({ id });
    },
  );

  app.post(
    '/companies/:companyId/vouchers',
    {
      schema: {
        params: companyParams,
        body: z.object({
          type: z.enum(VOUCHER_TYPES),
          date: isoDate,
          number: z.string().min(1),
          narration: z.string().optional(),
          lines: z.array(z.object({ ledgerId: z.string().uuid(), amount })).min(1),
        }),
      },
    },
    async (req, reply) => {
      const id = await books.postVoucher(req.params.companyId, req.body);
      return reply.status(201).send({ id });
    },
  );

  const range = z.object({ from: isoDate.optional(), to: isoDate.optional() });

  app.get(
    '/companies/:companyId/vouchers',
    { schema: { params: companyParams, querystring: range } },
    async (req) =>
      (await books.listVouchers(req.params.companyId, req.query.from, req.query.to)).map((v) => ({
        ...v,
        lines: v.lines.map((l) => ({ ...l, amount: toDecimalString(l.amount) })),
      })),
  );

  app.get(
    '/companies/:companyId/reports/trial-balance',
    { schema: { params: companyParams, querystring: z.object({ upTo: isoDate.optional() }) } },
    async (req) => {
      const tb = await books.trialBalance(req.params.companyId, req.query.upTo);
      return {
        rows: tb.rows.map((r) => ({
          ...r,
          debit: toDecimalString(r.debit),
          credit: toDecimalString(r.credit),
        })),
        totalDebit: toDecimalString(tb.totalDebit),
        totalCredit: toDecimalString(tb.totalCredit),
      };
    },
  );

  app.get(
    '/companies/:companyId/events',
    {
      schema: {
        params: companyParams,
        querystring: z.object({ after: z.coerce.number().int().min(0).default(0) }),
      },
    },
    async (req) => books.events(req.params.companyId, req.query.after),
  );

  const exportQuery = z.object({
    company: z.string().min(1),
    from: isoDate.optional(),
    to: isoDate.optional(),
  });

  app.get(
    '/companies/:companyId/export/tally/masters.xml',
    { schema: { params: companyParams, querystring: exportQuery } },
    async (req, reply) => {
      const ledgers = await books.listLedgers(req.params.companyId);
      return reply
        .type('application/xml')
        .send(exportLedgers(ledgers, { company: req.query.company }));
    },
  );

  app.get(
    '/companies/:companyId/export/tally/vouchers.xml',
    { schema: { params: companyParams, querystring: exportQuery } },
    async (req, reply) => {
      const [ledgers, vouchers] = await Promise.all([
        books.listLedgers(req.params.companyId),
        books.listVouchers(req.params.companyId, req.query.from, req.query.to),
      ]);
      const xml = exportVouchers(
        vouchers.map((voucher) => ({ voucher, action: 'Create' as const })),
        ledgers,
        { company: req.query.company },
      );
      return reply.type('application/xml').send(xml);
    },
  );

  if (opts.webDist) {
    await app.register(fastifyStatic, { root: opts.webDist, wildcard: false });
    app.setNotFoundHandler((req, reply) =>
      req.method === 'GET' && !req.url.startsWith('/companies')
        ? reply.sendFile('index.html')
        : reply.status(404).send({ error: 'not_found' }),
    );
  }

  return app;
}
