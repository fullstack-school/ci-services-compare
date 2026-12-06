import pg from 'pg';

// Two users with fixed tokens, so every test run (and the README) can sign in without a sign-up flow.
export const USERS = [
  { id: 1, name: 'alice', token: 'alice-token' },
  { id: 2, name: 'bob', token: 'bob-token' },
] as const;

export function connect(url = process.env.DATABASE_URL): pg.Pool {
  if (!url) throw new Error('DATABASE_URL is not set');
  return new pg.Pool({ connectionString: url, max: 5 });
}

// #region migrate
export async function migrate(db: pg.Pool): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id integer PRIMARY KEY,
      name text NOT NULL,
      token text NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS notes (
      id serial PRIMARY KEY,
      owner_id integer NOT NULL REFERENCES users(id),
      body text NOT NULL
    );
  `);
  for (const u of USERS) {
    await db.query(
      'INSERT INTO users (id, name, token) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
      [u.id, u.name, u.token],
    );
  }
}
// #endregion
