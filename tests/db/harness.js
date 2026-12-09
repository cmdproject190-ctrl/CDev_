import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

export async function createDb() {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(readFileSync(join(here, 'supabase-stub.sql'), 'utf8'));
  const migDir = join(root, 'supabase', 'migrations');
  for (const f of readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
    try {
      await db.exec(readFileSync(join(migDir, f), 'utf8'));
    } catch (e) {
      throw new Error(`migration ${f} failed: ${e.message}`);
    }
  }
  await db.exec(readFileSync(join(root, 'supabase', 'seed.sql'), 'utf8'));
  return db;
}

/** Create an auth user (as the platform would) and return its id. */
export async function createUser(db, email, { role = 'staff', fullName, active = true } = {}) {
  const { rows } = await db.query(
    `insert into auth.users (email, raw_app_meta_data, raw_user_meta_data)
     values ($1, $2, $3) returning id`,
    [email, JSON.stringify({ role }), JSON.stringify({ full_name: fullName ?? email })],
  );
  if (!active) await db.query('update public.profiles set is_active = false where id = $1', [rows[0].id]);
  return rows[0].id;
}

/**
 * Run fn inside a transaction as an API caller.
 * userId = null -> anon. Otherwise authenticated with that JWT subject.
 * The transaction is committed on success, rolled back on error.
 */
export async function as(db, userId, fn) {
  return db.transaction(async (tx) => {
    if (userId) {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
      await tx.exec('set local role authenticated');
    } else {
      await tx.query(`select set_config('request.jwt.claim.sub', '', true)`);
      await tx.exec('set local role anon');
    }
    return fn(tx);
  });
}
