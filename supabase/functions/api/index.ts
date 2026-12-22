import postgres from 'npm:postgres@4.3.0';
import { makeHandler } from './server.js';
import { ENVIRONMENTS, VERCEL } from './config.js';
Deno.serve(makeHandler({ postgres, dbUrl: Deno.env.get('SUPABASE_DB_URL'), vercel: VERCEL, environments: ENVIRONMENTS }));
