import { openDb } from '../src/db/node-sqlite.js';
import { createApp, migrate } from '../src/core/app.js';
import { seed } from '../src/core/seed.js';
export async function setup({ now } = {}) {
  const db = openDb(); migrate(db);
  await seed(db, { iterations: 1000 });
  const app = createApp({ db, ...(now ? { now } : {}) });
  const call = (method, path, body = {}, token = null, query = {}) => app.handle({ method, path, body, token, query });
  const login = async (email) => (await call('POST', '/auth/login', { email, password: 'demo1234' })).setToken;
  return { db, app, call, login };
}
export const buyer = { name: 'Test Alıcı', phone: '+994501234567', city: 'Bakı', address: 'Test küçəsi 1, mənzil 2' };
