import { buildApp } from './app.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';

const pool = createPool();
if (process.env.MIGRATE_ON_START !== 'false') await migrate(pool);
const app = await buildApp(pool, { webDist: process.env.WEB_DIST });
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });
