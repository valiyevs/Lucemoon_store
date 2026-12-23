// Stores' papers in Supabase Storage: a private bucket with no access rules, so only this function's own key opens it.
// The daily copies use the same calls on their own private bucket.
// url and key come from the function's built-in settings and are kept nowhere else.
export function documentStorage({ url, key, legacyKey, bucket = 'seller-documents', replace = false, fetch: f = fetch }) {
  if (!url || !(key || legacyKey)) return null;
  const auth = key ? { apikey: key } : { apikey: legacyKey, Authorization: 'Bearer ' + legacyKey };
  const at = (path) => `${url}/storage/v1/object/${bucket}/${path}`;
  const call = async (method, path, opts = {}) => {
    const r = await f(at(path), { method, ...opts, headers: { ...auth, ...opts.headers }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { const text = (await r.text()).slice(0, 200); if (method !== 'POST' && (r.status === 404 || /not_?found/i.test(text))) return null; throw new Error(`storage ${method} ${r.status} ${text}`); }
    return r;
  };
  return {
    put: async (path, bytes, type) => { await call('POST', path, { body: bytes, headers: { 'Content-Type': type, 'x-upsert': String(replace) } }); },
    get: async (path) => { const r = await call('GET', path); return r && new Uint8Array(await r.arrayBuffer()); },
    del: async (path) => { await call('DELETE', path); }
  };
}
