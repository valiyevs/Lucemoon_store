import { openDb } from '../src/db/node-sqlite.js';
import { createApp, migrate } from '../src/core/app.js';
import { seed } from '../src/core/seed.js';
export async function setup({ now } = {}) {
  const db = openDb(); migrate(db);
  await seed(db, { password: 'demo1234', iterations: 1000 });
  const app = createApp({ db, ...(now ? { now } : {}) });
  const call = (method, path, body = {}, token = null, query = {}) => app.handle({ method, path, body, token, query });
  const portalOf = (email) => (email.startsWith('admin') ? 'admin' : email.startsWith('satici') ? 'seller' : 'buyer');
  const login = async (email, portal = portalOf(email)) => (await call('POST', '/auth/login', { email, password: 'demo1234', portal })).setToken;
  return { db, app, call, login };
}
export const buyer = { name: 'Test Alıcı', phone: '+994501234567', city: 'Bakı', address: 'Test küçəsi 1, mənzil 2' };
