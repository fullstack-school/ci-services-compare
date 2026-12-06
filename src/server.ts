import { createApp } from './app.ts';
import { connect, migrate } from './db.ts';

const db = connect();
await migrate(db);
const port = Number(process.env.PORT ?? 3000);
createApp(db).listen(port, () => console.log(`notes API on http://localhost:${port}`));
