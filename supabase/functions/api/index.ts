import postgres from 'npm:postgres@4.3.0';
import { makeHandler } from './server.js';
import { documentStorage } from './storage.js';
import { brevoMailer } from './mailer.js';
import { ENVIRONMENTS, VERCEL } from './config.js';
const env = (k: string) => Deno.env.get(k);
const own = { url: env('SUPABASE_URL'), key: JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default, legacyKey: env('SUPABASE_SERVICE_ROLE_KEY') };
const files = documentStorage(own), backups = documentStorage({ ...own, bucket: 'backups', replace: true });
// deno-lint-ignore no-explicit-any
const later = (p: Promise<unknown>) => (globalThis as any).EdgeRuntime?.waitUntil(p);
Deno.serve(makeHandler({ postgres, dbUrl: env('SUPABASE_DB_URL'), vercel: VERCEL, environments: ENVIRONMENTS, files, backups, secret: env, sendMail: brevoMailer({ key: env('BREVO_API_KEY') }), later }));
