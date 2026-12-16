// Adapter over Node's built-in SQLite (node:sqlite, Node >= 22.5). The core only uses
// all/get/run/exec, so swapping in PostgreSQL later means one new adapter.
import { DatabaseSync } from 'node:sqlite';
export function openDb(file = ':memory:') {
  const db = new DatabaseSync(file);
  const cache = new Map();
  const stmt = (sql) => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  return {
    all: (sql, p = []) => stmt(sql).all(...p),
    get: (sql, p = []) => stmt(sql).get(...p),
    run: (sql, p = []) => { const r = stmt(sql).run(...p); return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) }; },
    exec: (sql) => db.exec(sql),
    close: () => db.close()
  };
}
