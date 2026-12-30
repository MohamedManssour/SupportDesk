import { before, after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import request from 'supertest';
import type { PGlite } from '@electric-sql/pglite';
import { openDatabase } from '../server/database.js';
import { createApp } from '../server/app.js';
import { createAsset, getAsset, updateAsset } from '../server/assets.js';
import { getDashboard } from '../server/dashboard.js';
import { createTicket, updateTicket, addNote, getTicket, saveEvidence } from '../server/tickets.js';
import { practiceTicket } from '../shared/practice.js';
import { emptyInvestigation } from '../shared/tickets.js';
import type { AssetInput } from '../shared/assets.js';

const equipment: AssetInput = {
  assetTag: 'LAB-01',
  name: 'Practice laptop',
  type: 'laptop',
  model: '',
  serialNumber: '',
  assignedTo: '',
  location: 'Training room',
  status: 'in_stock',
  condition: 'good',
  purchasedOn: null,
  warrantyExpiresOn: null,
  notes: '',
};
const fixture = JSON.parse(
  await readFile(new URL('../samples/diagnostic-demo.json', import.meta.url), 'utf8'),
);

describe('Dashboard and asset operations', () => {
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
    await db.exec('TRUNCATE tickets,ticket_events,assets,asset_events RESTART IDENTITY CASCADE');
  });

  it('returns honest empty metrics and rejects unsupported dashboard windows', async () => {
    const response = await request(app).get('/api/dashboard?days=7').expect(200);
    assert.equal(response.body.tickets.total, 0);
    assert.equal(response.body.tickets.averageResolutionHours, null);
    assert.equal(response.body.assets.total, 0);
    assert.equal(response.body.trend.length, 7);
    assert.ok(
      response.body.trend.every(
        (day: { created: number; resolved: number }) => day.created === 0 && day.resolved === 0,
      ),
    );
    await request(app).get('/api/dashboard?days=14').expect(400);
    await request(app).get('/api/dashboard?unknown=true').expect(400);
  });

  it('registers, normalises and updates an asset while preventing duplicate tags and stale saves', async () => {
    const response = await request(app)
      .post('/api/assets')
      .send({ ...equipment, assetTag: ' lab-01 ' })
      .expect(201);
    const id = response.body.asset.id;
    assert.equal(response.body.asset.assetTag, 'LAB-01');
    assert.equal(response.body.events.length, 1);
    await request(app).post('/api/assets').send(equipment).expect(409);
    const assigned = { ...equipment, status: 'in_use', assignedTo: 'Training team' };
    const updated = await request(app)
      .put(`/api/assets/${id}`)
      .send({ version: 1, asset: assigned })
      .expect(200);
    assert.equal(updated.body.asset.version, 2);
    assert.equal(updated.body.events.length, 2);
    await request(app).put(`/api/assets/${id}`).send({ version: 1, asset: equipment }).expect(409);
    assert.equal((await getAsset(db, id)).asset.assignedTo, 'Training team');
  });

  it('rejects missing assignments, impossible dates and warranty before purchase', async () => {
    for (const asset of [
      { ...equipment, status: 'in_use' },
      { ...equipment, purchasedOn: '2026-02-30' },
      { ...equipment, purchasedOn: '2026-12-01', warrantyExpiresOn: '2026-01-01' },
      { ...equipment, unexpected: true },
    ])
      await request(app).post('/api/assets').send(asset).expect(400);
    assert.equal((await getDashboard(db, 7)).assets.total, 0);
  });

  it('links and unlinks tickets, counts active requests, and retains history when equipment is retired', async () => {
    const { asset } = await createAsset(db, equipment);
    const created = await request(app)
      .post('/api/tickets')
      .send({ ...practiceTicket(0), assetId: asset.id })
      .expect(201);
    assert.equal(created.body.asset.assetTag, 'LAB-01');
    let listed = await request(app).get('/api/assets').expect(200);
    assert.equal(listed.body.assets[0].activeTickets, 1);
    await updateAsset(db, asset.id, 1, { ...equipment, status: 'retired' });
    assert.equal((await getAsset(db, asset.id)).ticketCount, 1);
    const resolved = await updateTicket(db, created.body.ticket.id, {
      version: 1,
      status: 'resolved',
    });
    listed = await request(app).get('/api/assets').expect(200);
    assert.equal(listed.body.assets[0].activeTickets, 0);
    await request(app)
      .patch(`/api/tickets/${resolved.ticket.id}`)
      .send({ version: resolved.ticket.version, assetId: null })
      .expect(200);
    assert.equal((await getAsset(db, asset.id)).ticketCount, 0);
    await request(app)
      .post('/api/tickets')
      .send({ ...practiceTicket(0), assetId: '00000000-0000-4000-8000-000000000001' })
      .expect(400);
  });

  it('keeps resolution timing stable after notes and counts actual re-resolution events', async () => {
    let detail = await createTicket(db, practiceTicket(1));
    await db.query(
      "UPDATE tickets SET created_at=clock_timestamp()-interval '4 hours' WHERE id=$1",
      [detail.ticket.id],
    );
    detail = await updateTicket(db, detail.ticket.id, { version: 1, status: 'resolved' });
    const resolvedAt = detail.ticket.resolvedAt;
    assert.ok(resolvedAt);
    detail = await addNote(db, detail.ticket.id, 'Follow-up note after successful resolution.');
    assert.equal(detail.ticket.resolvedAt, resolvedAt);
    let dashboard = await getDashboard(db, 7);
    assert.equal(dashboard.tickets.resolutionSample, 1);
    assert.ok(Math.abs(dashboard.tickets.averageResolutionHours! - 4) < 0.01);
    detail = await updateTicket(db, detail.ticket.id, {
      version: detail.ticket.version,
      status: 'open',
    });
    assert.equal(detail.ticket.resolvedAt, null);
    dashboard = await getDashboard(db, 7);
    assert.equal(dashboard.tickets.resolutionSample, 0);
    assert.equal(
      dashboard.trend.reduce((n, day) => n + day.resolved, 0),
      1,
    );
    detail = await updateTicket(db, detail.ticket.id, {
      version: detail.ticket.version,
      status: 'resolved',
    });
    await updateTicket(db, detail.ticket.id, {
      version: detail.ticket.version,
      status: 'resolved',
    });
    dashboard = await getDashboard(db, 7);
    assert.equal(
      dashboard.trend.reduce((n, day) => n + day.resolved, 0),
      2,
    );
    assert.equal(dashboard.tickets.resolutionSample, 1);
  });

  it('aggregates the whole database beyond the inbox display limit', async () => {
    await db.exec(`INSERT INTO tickets (id,customer_name,customer_email,subject,description,category)
      SELECT ('00000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid, 'Practice User','user@example.com','Support request ' || i,'Fictional support request for aggregation.','technical'
      FROM generate_series(1,205) i`);
    const list = await request(app).get('/api/tickets').expect(200);
    assert.equal(list.body.tickets.length, 200);
    const dashboard = await getDashboard(db, 30);
    assert.equal(dashboard.tickets.total, 205);
    assert.equal(dashboard.tickets.active, 205);
    assert.equal(dashboard.priorities.find((item) => item.priority === 'normal')!.count, 205);
    assert.equal(
      dashboard.trend.reduce((n, day) => n + day.created, 0),
      205,
    );
  });

  it('uses exact aging and warranty boundaries and excludes retired assets from warranty attention', async () => {
    const now = new Date('2026-12-28T12:00:00Z');
    const dates = ['2026-12-27', '2026-12-28', '2027-01-27', '2027-01-28', null, '2026-12-01'];
    for (const [i, date] of dates.entries())
      await createAsset(db, {
        ...equipment,
        assetTag: `LAB-${i}`,
        warrantyExpiresOn: date,
        status: i === 5 ? 'retired' : 'in_stock',
      });
    for (const hours of [23, 24, 72, 168]) {
      const { ticket } = await createTicket(db, practiceTicket(0));
      await db.query('UPDATE tickets SET created_at=$2 WHERE id=$1', [
        ticket.id,
        new Date(now.getTime() - hours * 3600000).toISOString(),
      ]);
    }
    const dashboard = await getDashboard(db, 7, now);
    assert.deepEqual(
      dashboard.aging.map((bucket) => bucket.count),
      [1, 1, 1, 1],
    );
    assert.equal(dashboard.tickets.aged, 2);
    assert.equal(dashboard.assets.warrantyDue, 2);
    assert.equal(dashboard.assets.warrantyExpired, 1);
    assert.equal(dashboard.assets.warrantyUnknown, 1);
    assert.equal(dashboard.warranty.length, 3);
  });

  it('distinguishes simulated and live-labelled reports and missing verification', async () => {
    const first = await createTicket(db, practiceTicket(0));
    const second = await createTicket(db, practiceTicket(1));
    await createTicket(db, practiceTicket(2));
    await saveEvidence(db, first.ticket.id, 1, { kind: 'diagnostic', value: fixture });
    await saveEvidence(db, second.ticket.id, 1, {
      kind: 'diagnostic',
      value: { ...fixture, source: 'live' },
    });
    await saveEvidence(db, first.ticket.id, 2, {
      kind: 'investigation',
      value: { ...emptyInvestigation, verificationStatus: 'failed' },
    });
    const dashboard = await getDashboard(db, 7);
    assert.equal(dashboard.evidence.simulatedReports, 1);
    assert.equal(dashboard.evidence.liveReports, 1);
    assert.equal(dashboard.evidence.reportsWithWarnings, 2);
    assert.equal(dashboard.evidence.reportsWithUnavailable, 2);
    assert.equal(dashboard.evidence.failed, 1);
    assert.equal(dashboard.evidence.notTested, 2);
  });

  it('paginates/searches literally and exports all matching inventory with spreadsheet-safe text', async () => {
    await createAsset(db, {
      ...equipment,
      name: '=1+1',
      notes: 'A comma, a "quote" and\na newline.',
    });
    await createAsset(db, { ...equipment, assetTag: 'LAB-02', name: 'Monitor 10%' });
    const one = await request(app).get('/api/assets?limit=1&offset=1').expect(200);
    assert.equal(one.body.assets[0].assetTag, 'LAB-02');
    assert.equal(one.body.total, 2);
    const percent = await request(app).get('/api/assets').query({ search: '%' }).expect(200);
    assert.equal(percent.body.total, 1);
    const csv = await request(app).get('/api/assets/export.csv?limit=1').expect(200);
    assert.match(csv.text, /"'=1\+1"/);
    assert.match(csv.text, /LAB-02/);
    assert.match(csv.text, /""quote""/);
    await request(app).get('/api/assets?limit=201').expect(400);
  });

  it('rolls back an asset update if activity cannot be saved', async () => {
    const { asset } = await createAsset(db, equipment);
    await db.exec(
      "ALTER TABLE asset_events ADD CONSTRAINT fail_asset_event CHECK (body NOT LIKE 'Updated%')",
    );
    try {
      await assert.rejects(() =>
        updateAsset(db, asset.id, 1, { ...equipment, location: 'New location' }),
      );
      assert.equal((await getAsset(db, asset.id)).asset.location, 'Training room');
      assert.equal((await getAsset(db, asset.id)).asset.version, 1);
    } finally {
      await db.exec('ALTER TABLE asset_events DROP CONSTRAINT fail_asset_event');
    }
  });

  it('backfills known legacy resolution events without substituting note timestamps', async () => {
    let detail = await createTicket(db, practiceTicket(0));
    detail = await updateTicket(db, detail.ticket.id, { version: 1, status: 'resolved' });
    const eventTime = detail.events.find((event) => event.kind === 'status')!.createdAt;
    await addNote(db, detail.ticket.id, 'A later note must not change the resolution time.');
    await db.exec(
      'ALTER TABLE ticket_events DROP COLUMN new_status; ALTER TABLE tickets DROP COLUMN resolved_at',
    );
    await db.exec(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    const reloaded = await getTicket(db, detail.ticket.id);
    assert.equal(reloaded.ticket.resolvedAt, eventTime);
    await db.exec(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
    assert.equal((await getTicket(db, detail.ticket.id)).ticket.resolvedAt, eventTime);
  });
});
