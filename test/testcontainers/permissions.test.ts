import type { AddressInfo } from 'node:net';
import { after, before } from 'node:test';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type pg from 'pg';
import { createApp } from '../../src/app.ts';
import { connect, migrate } from '../../src/db.ts';
import { permissionTests } from '../permissions.ts';

let container: StartedPostgreSqlContainer;
let db: pg.Pool;
let server: ReturnType<typeof createApp>;
let url = '';

// #region testcontainers
before(async () => {
  // The test starts its own Postgres on a random port, with the same flags as the other two jobs.
  container = await new PostgreSqlContainer('postgres:18-alpine')
    .withCommand(['postgres', '-c', 'fsync=off', '-c', 'synchronous_commit=off'])
    .start();
  db = connect(container.getConnectionUri());
  await migrate(db);
  server = createApp(db).listen(0);
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await db.end();
  await container.stop();
});
// #endregion

permissionTests(() => url);
