import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type pg from 'pg';

type User = { id: number; name: string };

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try {
    const parsed = JSON.parse(raw || '{}');
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

async function caller(db: pg.Pool, req: IncomingMessage): Promise<User | null> {
  const match = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
  if (!match) return null;
  const { rows } = await db.query('SELECT id, name FROM users WHERE token = $1', [match[1]]);
  return rows[0] ?? null;
}

// #region routes
async function handle(db: pg.Pool, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/health') {
    const { rows } = await db.query("SELECT current_setting('fsync') AS fsync");
    return send(res, 200, { ok: true, fsync: rows[0].fsync });
  }

  const user = await caller(db, req);
  if (!user) return send(res, 401, { error: 'Sign in first.' });

  if (url.pathname === '/notes' && req.method === 'GET') {
    const { rows } = await db.query('SELECT id, body FROM notes WHERE owner_id = $1 ORDER BY id', [
      user.id,
    ]);
    return send(res, 200, rows);
  }
  if (url.pathname === '/notes' && req.method === 'POST') {
    const { body } = await readJson(req);
    if (typeof body !== 'string' || body === '')
      return send(res, 400, { error: 'body is required' });
    const { rows } = await db.query(
      'INSERT INTO notes (owner_id, body) VALUES ($1, $2) RETURNING id, body',
      [user.id, body],
    );
    return send(res, 201, rows[0]);
  }

  const one = /^\/notes\/(\d+)$/.exec(url.pathname);
  if (one) {
    // Someone else's note answers 404, the same as a note that doesn't exist.
    const where = 'WHERE id = $1 AND owner_id = $2';
    if (req.method === 'GET') {
      const { rows } = await db.query(`SELECT id, body FROM notes ${where}`, [one[1], user.id]);
      return rows[0] ? send(res, 200, rows[0]) : send(res, 404, { error: 'Not found.' });
    }
    if (req.method === 'DELETE') {
      const { rowCount } = await db.query(`DELETE FROM notes ${where}`, [one[1], user.id]);
      return rowCount ? send(res, 204, null) : send(res, 404, { error: 'Not found.' });
    }
  }
  return send(res, 404, { error: 'Not found.' });
}
// #endregion

export function createApp(db: pg.Pool): Server {
  return createServer((req, res) => {
    handle(db, req, res).catch((err: unknown) => {
      console.error(err);
      if (!res.headersSent) send(res, 500, { error: 'Server error.' });
    });
  });
}
