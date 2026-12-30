import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { createApp } from './app.js';
import { openDatabase } from './database.js';
import { seedIfEmpty } from './seed.js';

const dataDirectory = path.resolve('data', 'supportdesk');
await mkdir(path.dirname(dataDirectory), { recursive: true });
const db = await openDatabase(dataDirectory);
await seedIfEmpty(db);
const app = createApp(db);
const clientDirectory = path.resolve('dist', 'client');
if (existsSync(clientDirectory)) app.use(express.static(clientDirectory));

// This local learning release has no login. Keep it on the local computer.
const server = app.listen(3001, '127.0.0.1', () => {
  console.log('SupportDesk API: http://127.0.0.1:3001');
  console.log('Development UI: http://127.0.0.1:5173');
  console.log('Local learning demo. Use fictional data only. AI is not connected.');
});
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('error', async (error) => {
  console.error('Could not start SupportDesk:', error.message);
  await db.close();
  process.exitCode = 1;
});
