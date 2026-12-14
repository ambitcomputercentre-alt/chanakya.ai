// Postgres layer. Uses Supabase/Postgres when DATABASE_URL is set,
// otherwise an embedded Postgres (PGlite) stored in ./data/pglite for offline development and tests.
import fs from 'node:fs';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';

pg.types.setTypeParser(20, Number); // bigint (COUNT, SUM)
pg.types.setTypeParser(1700, Number); // numeric (AVG)

const NO_ID_TABLES = new Set(['app_settings', 'reminders_sent', 'sessions']);

// Translate the SQLite-flavoured SQL used across the app into Postgres SQL
export function translate(sql) {
  let s = sql.replace(/^\s*PRAGMA[^;]*;?/gim, '');
  s = s.replace(/datetime\('now'\)/g, "to_char(now(), 'YYYY-MM-DD HH24:MI:SS')");
  if (/^\s*(CREATE|ALTER)/i.test(s)) {
    s = s.replace(/INTEGER PRIMARY KEY AUTOINCREMENT/gi, 'SERIAL PRIMARY KEY').replace(/\bREAL\b/g, 'DOUBLE PRECISION');
  }
  if (/^\s*INSERT OR IGNORE/i.test(s)) s = s.replace(/INSERT OR IGNORE/i, 'INSERT') + ' ON CONFLICT DO NOTHING';
  let n = 0;
  let out = '';
  let quote = false;
  for (const ch of s) {
    if (ch === "'") quote = !quote;
    out += ch === '?' && !quote ? `$${++n}` : ch;
  }
  return out;
}

const norm = (v) => (typeof v === 'bigint' ? Number(v) : v);
const normRows = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, norm(v)])));

let driver; // { query(sql, params, client) , connect() }
if (process.env.DATABASE_URL) {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DB_POOL_MAX || 5),
    ssl: process.env.DATABASE_SSL === 'off' ? false : { rejectUnauthorized: false },
  });
  driver = {
    query: (sql, params, client) => (client || pool).query(sql, params),
    connect: () => pool.connect(),
    pooled: true,
  };
  console.log('Database: Supabase / Postgres (DATABASE_URL)');
} else {
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'pglite');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const lite = new PGlite(dir, { parsers: { 20: Number, 1700: Number } });
  await lite.waitReady;
  driver = {
    query: async (sql, params) => {
      // PGlite takes one statement per parameterised query; use exec for multi-statement scripts
      if (!params?.length && sql.split(';').filter((x) => x.trim()).length > 1) {
        await lite.exec(sql);
        return { rows: [], rowCount: 0 };
      }
      const r = await lite.query(sql, params);
      return { rows: normRows(r.rows), rowCount: r.affectedRows ?? r.rows.length };
    },
    connect: async () => ({ release() {}, query: (sql, params) => driver.query(sql, params) }),
  };
  console.log('Database: embedded Postgres (set DATABASE_URL to use Supabase)');
}

const als = new AsyncLocalStorage(); // holds the connection of an open BEGIN ... COMMIT block

function run(sql, params = []) {
  const holder = als.getStore();
  const text = translate(sql);
  if (!text.trim()) return Promise.resolve({ rows: [], rowCount: 0 });
  if (holder && !holder.done) return holder.ready.then(() => driver.query(text, params, holder.client));
  return driver.query(text, params);
}

export const db = {
  prepare(sql) {
    const insert = /^\s*INSERT\s+(OR\s+\w+\s+)?INTO\s+(\w+)/i.exec(sql);
    const withId = insert && !NO_ID_TABLES.has(insert[2].toLowerCase()) && !/RETURNING/i.test(sql);
    return {
      get: async (...p) => (await run(sql, p)).rows[0],
      all: async (...p) => (await run(sql, p)).rows,
      run: async (...p) => {
        const r = await run(withId ? `${sql} RETURNING id` : sql, p);
        return { lastInsertRowid: withId ? r.rows[0]?.id : undefined, changes: r.rowCount };
      },
    };
  },
  // exec handles scripts plus BEGIN / COMMIT / ROLLBACK on a dedicated connection
  exec(sql) {
    const cmd = sql.trim().toUpperCase();
    if (cmd === 'BEGIN') {
      if (!driver.pooled) return run('BEGIN');
      const holder = { done: false, client: null };
      holder.ready = driver.connect().then((c) => { holder.client = c; return c.query('BEGIN'); });
      als.enterWith(holder); // later queries in this request reuse the connection
      return holder.ready;
    }
    if (cmd === 'COMMIT' || cmd === 'ROLLBACK') {
      if (!driver.pooled) return run(cmd);
      const holder = als.getStore();
      if (!holder) return Promise.resolve();
      als.enterWith(undefined);
      return holder.ready.then(() => holder.client.query(cmd)).finally(() => { holder.done = true; holder.client.release(); });
    }
    return run(sql).then(() => undefined);
  },
};

// Supabase exposes the public schema through its REST API. Turning on row level security
// (with no policies) blocks that route; this server connects as the owner and is unaffected.
export async function lockDownTables() {
  await db.exec(`DO $$ DECLARE r record; BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    END LOOP; END $$`);
}
