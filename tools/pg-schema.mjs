// Writes the whole PostgreSQL schema from the one in src/core/schema.js to supabase/schema.sql: npm run schema:pg
// A change to a database that already runs goes into a new file in supabase/migrations.
import { writeFileSync } from 'node:fs';
import { SCHEMA } from '../src/core/schema.js';
import { pgSchema } from '../src/db/postgres.js';
writeFileSync(new URL('../supabase/schema.sql', import.meta.url), pgSchema(SCHEMA));
