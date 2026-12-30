import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/database.js';
import { createTicket, getTicket } from '../server/tickets.js';

const validRequest = {
  customerName: 'Alex Morgan',
  customerEmail: 'alex@example.com',
  subject: 'Question about my booking',
  description: 'Could you help me change the date of my booking?',
  category: 'booking' as const,
};

describe('SupportDesk API with an actual embedded PostgreSQL engine', () => {
  let db: PGlite;
  let app: ReturnType<typeof createApp>;
  before(async () => {
    db = await openDatabase();
    app = createApp(db);
  });
  after(async () => {
    await db.close();
  });
  beforeEach(async () => {
    await db.exec('TRUNCATE tickets, ticket_events RESTART IDENTITY CASCADE');
  });

  it('reports the actual milestone and AI availability', async () => {
    const response = await request(app).get('/api/health').expect(200);
    assert.equal(response.body.aiEnabled, false);
    assert.equal(response.body.database, 'embedded-postgresql');
  });

  it('creates, reads, and lists a request with its initial activity', async () => {
    const created = await request(app).post('/api/tickets').send(validRequest).expect(201);
    assert.equal(created.body.ticket.status, 'open');
    assert.equal(created.body.ticket.priority, 'normal');
    assert.equal(created.body.ticket.version, 1);
    assert.equal(created.body.ticket.number, 1001);
    assert.equal(created.body.events[0].kind, 'created');
    const loaded = await request(app).get(`/api/tickets/${created.body.ticket.id}`).expect(200);
    assert.deepEqual(loaded.body, created.body);
    const listed = await request(app).get('/api/tickets').expect(200);
    assert.equal(listed.body.counts.all, 1);
    assert.equal(listed.body.tickets[0].customerName, 'Alex Morgan');
  });

  it('normalises whitespace and email case at the server', async () => {
    const response = await request(app)
      .post('/api/tickets')
      .send({
        ...validRequest,
        customerName: '  Alex Morgan  ',
        customerEmail: ' Alex@EXAMPLE.COM ',
      })
      .expect(201);
    assert.equal(response.body.ticket.customerName, 'Alex Morgan');
    assert.equal(response.body.ticket.customerEmail, 'alex@example.com');
  });

  it('rejects invalid input and client attempts to set server-managed fields', async () => {
    await request(app)
      .post('/api/tickets')
      .send({ ...validRequest, customerEmail: 'invalid' })
      .expect(400);
    await request(app)
      .post('/api/tickets')
      .send({ ...validRequest, description: 'short' })
      .expect(400);
    await request(app)
      .post('/api/tickets')
      .send({ ...validRequest, status: 'resolved' })
      .expect(400);
    const list = await request(app).get('/api/tickets').expect(200);
    assert.equal(list.body.counts.all, 0);
  });

  it('records status and priority changes with the request update', async () => {
    const { ticket } = await createTicket(db, validRequest);
    const updated = await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .send({ version: 1, status: 'in_progress', priority: 'high' })
      .expect(200);
    assert.equal(updated.body.ticket.version, 2);
    assert.equal(updated.body.ticket.status, 'in_progress');
    assert.deepEqual(
      updated.body.events.map((event: { kind: string }) => event.kind),
      ['created', 'status', 'priority'],
    );
  });

  it('allows exactly one of two updates based on the same old version', async () => {
    const { ticket } = await createTicket(db, validRequest);
    const responses = await Promise.all([
      request(app).patch(`/api/tickets/${ticket.id}`).send({ version: 1, status: 'resolved' }),
      request(app).patch(`/api/tickets/${ticket.id}`).send({ version: 1, priority: 'high' }),
    ]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
    const final = await getTicket(db, ticket.id);
    assert.equal(final.ticket.version, 2);
    assert.equal(final.events.length, 2);
  });

  it('saves internal notes as text and advances the request version', async () => {
    const { ticket } = await createTicket(db, validRequest);
    const body = "Customer asked for 'Friday' — keep the original context.";
    const response = await request(app)
      .post(`/api/tickets/${ticket.id}/notes`)
      .send({ body })
      .expect(201);
    assert.equal(response.body.ticket.version, 2);
    assert.equal(response.body.events.at(-1).body, body);
    assert.equal(response.body.events.at(-1).kind, 'note');
    await request(app).post(`/api/tickets/${ticket.id}/notes`).send({ body: ' ' }).expect(400);
  });

  it('filters by status and searches text literally, including percent signs', async () => {
    const { ticket } = await createTicket(db, {
      ...validRequest,
      subject: 'Question about a 10% discount',
    });
    await createTicket(db, { ...validRequest, customerName: 'Different Person' });
    await request(app)
      .patch(`/api/tickets/${ticket.id}`)
      .send({ version: 1, status: 'resolved' })
      .expect(200);
    const result = await request(app)
      .get('/api/tickets')
      .query({ status: 'resolved', search: '%' })
      .expect(200);
    assert.equal(result.body.tickets.length, 1);
    assert.equal(result.body.counts.all, 1);
    assert.equal(result.body.counts.resolved, 1);
    const quoteSearch = await request(app)
      .get('/api/tickets')
      .query({ search: "' OR 1=1 --" })
      .expect(200);
    assert.equal(quoteSearch.body.tickets.length, 0);
  });

  it('returns actionable errors for invalid filters, updates, ids, and missing records', async () => {
    await request(app).get('/api/tickets?status=unknown').expect(400);
    await request(app).get('/api/tickets/not-a-uuid').expect(400);
    await request(app).get(`/api/tickets/${randomUUID()}`).expect(404);
    await request(app)
      .post(`/api/tickets/${randomUUID()}/notes`)
      .send({ body: 'A real note' })
      .expect(404);
    const { ticket } = await createTicket(db, validRequest);
    await request(app).patch(`/api/tickets/${ticket.id}`).send({ status: 'resolved' }).expect(400);
    await request(app).patch(`/api/tickets/${ticket.id}`).send({ version: 1 }).expect(400);
    await request(app).get('/api/missing').expect(404);
  });

  it('handles malformed JSON and oversized request bodies', async () => {
    await request(app)
      .post('/api/tickets')
      .set('Content-Type', 'application/json')
      .send('{broken')
      .expect(400);
    await request(app)
      .post('/api/tickets')
      .send({ ...validRequest, description: 'x'.repeat(40000) })
      .expect(413);
  });

  it('rolls back a ticket if saving its initial activity fails', async () => {
    // Force the second write to fail, then verify there is no partial first write.
    await db.exec(
      "ALTER TABLE ticket_events ADD CONSTRAINT test_reject_create CHECK (kind <> 'created')",
    );
    try {
      await assert.rejects(() => createTicket(db, validRequest));
      const result = await db.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM tickets',
      );
      assert.equal(result.rows[0].count, 0);
    } finally {
      await db.exec('ALTER TABLE ticket_events DROP CONSTRAINT test_reject_create');
    }
  });
});

it('keeps requests after the file-backed database is closed and reopened', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'supportdesk-test-'));
  let db: PGlite | undefined;
  try {
    const dataPath = path.join(folder, 'database');
    db = await openDatabase(dataPath);
    const { ticket } = await createTicket(db, validRequest);
    await db.close();
    db = await openDatabase(dataPath);
    const detail = await getTicket(db, ticket.id);
    assert.equal(detail.ticket.subject, validRequest.subject);
    assert.equal(detail.events.length, 1);
  } finally {
    if (db && !db.closed) await db.close();
    await rm(folder, { recursive: true, force: true });
  }
});
