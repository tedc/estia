import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pool } from 'pg';

export const MIGRATIONS_FOLDER = join(__dirname, '../drizzle');

interface JournalEntry {
  idx: number;
  when: number;
  tag: string;
}

const ADD_ENUM_VALUE = /^\s*ALTER TYPE\s+\S+\s+ADD VALUE\s+(?!IF NOT EXISTS)/i;

/**
 * Applies pending migrations like drizzle's migrator (same `drizzle.__drizzle_migrations` table,
 * hash and timestamps), with one difference: each migration commits on its own, and its
 * `ALTER TYPE … ADD VALUE` statements commit before the rest. Postgres refuses to use an enum value
 * added in a still-open transaction (55P04), which drizzle's single transaction hits whenever an
 * existing database is upgraded across a migration that adds a value and a later one that uses it.
 * A fresh database never shows the problem, because there the type is created in the same
 * transaction.
 *
 * `upTo` (a journal tag) stops after that migration: tests use it to build an older schema.
 */
export async function runMigrations(
  pool: Pool,
  options: { folder?: string; upTo?: string } = {},
): Promise<number> {
  const folder = options.folder ?? MIGRATIONS_FOLDER;
  const journal = JSON.parse(readFileSync(join(folder, 'meta/_journal.json'), 'utf8')) as {
    entries: JournalEntry[];
  };
  await pool.query('create schema if not exists drizzle');
  await pool.query(
    'create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)',
  );
  const last = await pool.query<{ created_at: string }>(
    'select created_at from drizzle.__drizzle_migrations order by created_at desc limit 1',
  );
  const lastWhen = last.rows[0] ? Number(last.rows[0].created_at) : 0;

  let applied = 0;
  for (const entry of journal.entries) {
    if (entry.when <= lastWhen) continue;
    const sql = readFileSync(join(folder, `${entry.tag}.sql`), 'utf8');
    const statements = sql
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0);
    // Idempotent, so a migration that failed after its enum values committed can be rerun.
    for (const statement of statements.filter((s) => ADD_ENUM_VALUE.test(s))) {
      await pool.query(statement.replace(/ADD VALUE\s+/i, 'ADD VALUE IF NOT EXISTS '));
    }
    const client = await pool.connect();
    try {
      await client.query('begin');
      for (const statement of statements.filter((s) => !ADD_ENUM_VALUE.test(s))) {
        await client.query(statement);
      }
      await client.query(
        'insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)',
        [createHash('sha256').update(sql).digest('hex'), entry.when],
      );
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw new Error(`Migration ${entry.tag} failed`, { cause: error });
    } finally {
      client.release();
    }
    applied += 1;
    if (entry.tag === options.upTo) break;
  }
  return applied;
}
