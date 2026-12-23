// The site's /api: passes each request on to the hosted API (supabase/functions/api) with Vercel's signed identity token,
// which is how the API knows the call comes from this site. The browser sees one address, so the sign-in cookie stays first-party.
import { API_URL } from '../supabase/api-url.js';
const PASS = ['content-type', 'cookie', 'x-requested-with', 'x-signature'];
const BACK = ['content-type', 'content-disposition', 'cache-control', 'x-content-type-options', 'retry-after'];
export default {
  async fetch(request) {
    const url = new URL(request.url); const path = url.searchParams.get('lmpath') ?? url.pathname.replace(/^\/api\/?/, ''); url.searchParams.delete('lmpath');
    if (path.split('/').some((x) => x === '..' || x === '.')) return Response.json({ error: 'not_found' }, { status: 404 });
    const headers = new Headers({ 'x-lm-gate': request.headers.get('x-vercel-oidc-token') || '', 'x-lm-ip': request.headers.get('x-real-ip') || '', 'x-region': 'eu-central-1' });
    for (const k of PASS) { const v = request.headers.get(k); if (v) headers.set(k, v); }
    const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer();
    let r; try { r = await fetch(`${API_URL}/${path.split('/').map(encodeURIComponent).join('/')}${url.search}`, { method: request.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(25000) }); }
    catch { return Response.json({ error: 'server_error' }, { status: 502 }); }
    const out = new Headers(); for (const k of BACK) { const v = r.headers.get(k); if (v) out.set(k, v); }
    for (const c of r.headers.getSetCookie()) if (c.startsWith('sid=')) out.append('set-cookie', c); // ours only, not the host's own
    return new Response(r.body, { status: r.status, headers: out });
  }
};
