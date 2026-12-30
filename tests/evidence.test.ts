import { before, after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/database.js';
import { createTicket, getTicket, saveEvidence } from '../server/tickets.js';
import { emptyInvestigation } from '../shared/tickets.js';
import { practiceTicket } from '../shared/practice.js';

const fixture = JSON.parse(
  await readFile(new URL('../samples/diagnostic-demo.json', import.meta.url), 'utf8'),
);
const completed = {
  ...emptyInvestigation,
  symptom: 'An old browser tab reports a conflict.',
  findings: 'The first update advanced the ticket version.',
  resolution: 'Reviewed the newest version before retrying.',
  verification: 'The initial edit remained and the reviewed retry succeeded.',
  verificationStatus: 'passed' as const,
};

describe('Support evidence', () => {
  let db: PGlite;
  let app: ReturnType<typeof createApp>;
  let id: string;
  before(async () => {
    db = await openDatabase();
    app = createApp(db);
  });
  after(async () => {
    await db.close();
  });
  beforeEach(async () => {
    await db.exec('TRUNCATE tickets, ticket_events RESTART IDENTITY CASCADE');
    id = (await createTicket(db, practiceTicket(1))).ticket.id;
  });

  it('saves evidence and a timeline entry atomically without changing the ticket status', async () => {
    const saved = await request(app)
      .put(`/api/tickets/${id}/investigation`)
      .send({ version: 1, investigation: completed })
      .expect(200);
    assert.deepEqual(saved.body.investigation, completed);
    assert.equal(saved.body.ticket.version, 2);
    assert.equal(saved.body.ticket.status, 'open');
    assert.match(saved.body.events.at(-1).body, /Verification: passed/);
  });

  it('allows a partial draft but rejects passed verification without evidence', async () => {
    await request(app)
      .put(`/api/tickets/${id}/investigation`)
      .send({ version: 1, investigation: { ...emptyInvestigation, verificationStatus: 'passed' } })
      .expect(400);
    const saved = await request(app)
      .put(`/api/tickets/${id}/investigation`)
      .send({ version: 1, investigation: { ...emptyInvestigation, symptom: 'Investigating now.' } })
      .expect(200);
    assert.equal(saved.body.investigation.verificationStatus, 'not_tested');
  });

  it('rejects stale worksheet and report updates without losing newer evidence', async () => {
    await request(app)
      .put(`/api/tickets/${id}/investigation`)
      .send({ version: 1, investigation: completed })
      .expect(200);
    await request(app)
      .put(`/api/tickets/${id}/investigation`)
      .send({ version: 1, investigation: emptyInvestigation })
      .expect(409);
    await request(app)
      .put(`/api/tickets/${id}/diagnostics`)
      .send({ version: 1, report: fixture })
      .expect(409);
    const detail = await getTicket(db, id);
    assert.deepEqual(detail.investigation, completed);
    assert.equal(detail.diagnosticReport, null);
    assert.equal(detail.events.length, 2);
  });

  it('round-trips the explicitly simulated report and preserves plain text', async () => {
    const report = structuredClone(fixture);
    report.checks[0].details = '<script>alert("not executable")</script>';
    const saved = await request(app)
      .put(`/api/tickets/${id}/diagnostics`)
      .send({ version: 1, report })
      .expect(200);
    assert.deepEqual(saved.body.diagnosticReport, report);
    assert.match(saved.body.events.at(-1).body, /demo-fixture/);
  });

  it('rejects unknown fields, unsupported report versions and duplicate check IDs', async () => {
    for (const report of [
      { ...fixture, schemaVersion: 2 },
      { ...fixture, secret: 'unexpected' },
      { ...fixture, checks: [fixture.checks[0], fixture.checks[0]] },
      { ...fixture, collectedAt: 'yesterday' },
      { ...fixture, checks: [] },
    ]) {
      await request(app)
        .put(`/api/tickets/${id}/diagnostics`)
        .send({ version: 1, report })
        .expect(400);
    }
    assert.equal((await getTicket(db, id)).ticket.version, 1);
  });

  it('rolls back evidence if the associated activity write fails', async () => {
    await db.exec(
      "ALTER TABLE ticket_events ADD CONSTRAINT reject_evidence_note CHECK (kind <> 'note')",
    );
    try {
      await assert.rejects(() =>
        saveEvidence(db, id, 1, { kind: 'investigation', value: completed }),
      );
      const detail = await getTicket(db, id);
      assert.equal(detail.investigation, null);
      assert.equal(detail.ticket.version, 1);
    } finally {
      await db.exec('ALTER TABLE ticket_events DROP CONSTRAINT reject_evidence_note');
    }
  });
});

it('migrates a milestone-1 table without losing tickets, then persists evidence across restart', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'supportdesk-migration-'));
  let db: PGlite | undefined;
  try {
    const dataPath = path.join(folder, 'database');
    db = await openDatabase(dataPath);
    const { ticket } = await createTicket(db, practiceTicket(0));
    await db.exec('ALTER TABLE tickets DROP COLUMN investigation, DROP COLUMN diagnostic_report');
    await db.close();
    db = await openDatabase(dataPath);
    assert.equal((await getTicket(db, ticket.id)).ticket.subject, ticket.subject);
    await saveEvidence(db, ticket.id, 1, { kind: 'investigation', value: completed });
    await saveEvidence(db, ticket.id, 2, { kind: 'diagnostic', value: fixture });
    await db.close();
    db = await openDatabase(dataPath);
    const detail = await getTicket(db, ticket.id);
    assert.deepEqual(detail.investigation, completed);
    assert.deepEqual(detail.diagnosticReport, fixture);
    assert.equal(detail.events.length, 3);
  } finally {
    if (db && !db.closed) await db.close();
    await rm(folder, { recursive: true, force: true });
  }
});
