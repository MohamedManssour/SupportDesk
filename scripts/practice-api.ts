// A disposable local API. This exercise never changes your saved workspace.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/database.js';
import { practiceTicket } from '../shared/practice.js';

const db = await openDatabase();
const server = createApp(db).listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
if (!address || typeof address === 'string') throw new Error('No local port was allocated.');
const base = `http://127.0.0.1:${address.port}`;
async function send(route: string, method: string, body?: unknown) {
  const response = await fetch(base + route, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}
try {
  const invalid = await send('/api/tickets', 'POST', {
    ...practiceTicket(0),
    customerEmail: 'invalid',
  });
  assert.equal(invalid.status, 400);
  console.log('1. Invalid email -> HTTP 400:', invalid.body.error.code);
  const created = await send('/api/tickets', 'POST', practiceTicket(0));
  assert.equal(created.status, 201);
  console.log('2. Corrected email -> HTTP 201; ticket version:', created.body.ticket.version);
  const route = `/api/tickets/${created.body.ticket.id}`;
  const first = await send(route, 'PATCH', { version: 1, priority: 'high' });
  assert.equal(first.status, 200);
  console.log('3. First edit -> HTTP 200; ticket version:', first.body.ticket.version);
  const stale = await send(route, 'PATCH', { version: 1, status: 'resolved' });
  assert.equal(stale.status, 409);
  console.log('4. Old version -> HTTP 409:', stale.body.error.code);
  const refreshed = await send(route, 'GET');
  assert.equal(refreshed.body.ticket.priority, 'high');
  assert.equal(refreshed.body.ticket.status, 'open');
  const retry = await send(route, 'PATCH', {
    version: refreshed.body.ticket.version,
    status: 'in_progress',
  });
  assert.equal(retry.status, 200);
  console.log('5. Reviewed retry -> HTTP 200; priority preserved:', retry.body.ticket.priority);
  console.log('Exercise passed. Temporary database discarded; repeat and explain each result.');
} finally {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await db.close();
}
