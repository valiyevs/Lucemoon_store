// Adapter over sql.js (SQLite compiled to WebAssembly) for the in-browser demo.
export function wrapSqlJs(db) {
  const norm = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
  return {
    all(sql, p = []) { const st = db.prepare(sql); st.bind(norm(p)); const out = []; while (st.step()) out.push(st.getAsObject()); st.free(); return out; },
    get(sql, p = []) { return this.all(sql, p)[0]; },
    run(sql, p = []) { db.run(sql, norm(p)); const r = db.exec('SELECT changes() AS c, last_insert_rowid() AS id')[0].values[0]; return { changes: r[0], lastInsertRowid: r[1] }; },
    exec(sql) { db.exec(sql); },
    raw: db
  };
}
