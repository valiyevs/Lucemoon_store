// Writes the PostgreSQL tables for Supabase from the one schema in src/core/schema.js: npm run schema:pg
import { mkdirSync, writeFileSync } from 'node:fs';
import { SCHEMA } from '../src/core/schema.js';
import { pgSchema } from '../src/db/postgres.js';
const dir = new URL('../supabase/migrations/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
writeFileSync(dir + '20261222180000_lucemoon_schema.sql', pgSchema(SCHEMA));
