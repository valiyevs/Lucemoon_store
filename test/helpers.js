import { openDb } from '../src/db/node-sqlite.js';
import { createApp, migrate } from '../src/core/app.js';
import { SCHEMA } from '../src/core/schema.js';
import { seed } from '../src/core/seed.js';
// The same tests run on both databases: SQLite in memory by default, PostgreSQL when TEST_PG_URL is set
// (npm i postgres; each test gets its own schema and the schema is dropped at the end).
const PG = process.env.TEST_PG_URL;
async function openPg() {
  const { default: postgres } = await import(process.env.TEST_PG_DRIVER || 'postgres');
  const { wrapPg, pgSchema, PG_OPTIONS } = await import('../src/db/postgres.js');
  const { after } = await import('node:test');
  const schema = 't_' + Math.random().toString(36).slice(2, 10);
  const sql = postgres(PG, { ...PG_OPTIONS, max: 4, onnotice() {}, connection: { search_path: schema } });
  await sql.unsafe(pgSchema(SCHEMA, schema));
  const conn = await sql.reserve(); const db = wrapPg(conn);
  after(async () => { conn.release(); await sql.unsafe(`DROP SCHEMA ${schema} CASCADE`); await sql.end({ timeout: 1 }); });
  return { db, sql, wrapPg };
}
export const isPg = !!PG;
export async function setup({ now, ...opts } = {}) {
  let db, pg = null;
  if (PG) { pg = await openPg(); db = pg.db; } else { db = openDb(); await migrate(db); }
  await seed(db, { password: 'demo1234', iterations: 1000 });
  const make = (d) => createApp({ db: d, ...(now ? { now } : {}), ...opts });
  const app = make(db);
  const call = (method, path, body = {}, token = null, query = {}) => app.handle({ method, path, body, token, query });
  const portalOf = (email) => (email.startsWith('admin') ? 'admin' : email.startsWith('satici') ? 'seller' : 'buyer');
  const login = async (email, portal = portalOf(email)) => (await call('POST', '/auth/login', { email, password: 'demo1234', portal })).setToken;
  return { db, app, call, login, pg, make };
}
export const buyer = { name: 'Test Alıcı', phone: '+994501234567', city: 'Bakı', address: 'Test küçəsi 1, mənzil 2' };
