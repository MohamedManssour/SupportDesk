import type { AssetSummary } from '../shared/assets.js';
import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import type {
  NewTicket,
  Investigation,
  DiagnosticReport,
  Ticket,
  TicketDetail,
  TicketEvent,
  TicketList,
  TicketStatus,
  TicketUpdate,
} from '../shared/tickets.js';
import { statusLabels } from '../shared/tickets.js';
import { HttpError } from './errors.js';

type TicketRow = {
  id: string;
  number: number;
  customer_name: string;
  customer_email: string;
  subject: string;
  description: string;
  category: Ticket['category'];
  status: Ticket['status'];
  priority: Ticket['priority'];
  version: number;
  created_at: Date;
  updated_at: Date;
  asset_id: string | null;
  resolved_at: Date | null;
  investigation: Investigation | null;
  diagnostic_report: DiagnosticReport | null;
};
type EventRow = {
  id: number;
  kind: TicketEvent['kind'];
  body: string;
  actor: string;
  created_at: Date;
};

function toTicket(row: TicketRow): Ticket {
  return {
    id: row.id,
    number: row.number,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    subject: row.subject,
    description: row.description,
    category: row.category,
    status: row.status,
    priority: row.priority,
    version: row.version,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    assetId: row.asset_id,
    resolvedAt: row.resolved_at?.toISOString() ?? null,
  };
}

export async function listTickets(
  db: PGlite,
  status?: TicketStatus,
  search = '',
): Promise<TicketList> {
  // Parameters keep user input separate from SQL instructions.
  // strpos implements literal search: '%' in an email is not a wildcard.
  const matchesSearch = `strpos(lower(concat_ws(' ', number::text, subject,
    customer_name, customer_email, description)), lower($2)) > 0`;
  const result = await db.query<TicketRow>(
    `
    SELECT * FROM tickets
    WHERE ($1::text IS NULL OR status = $1) AND ${matchesSearch}
    ORDER BY created_at DESC, number DESC LIMIT 200
  `,
    [status ?? null, search],
  );
  const counts = await db.query<TicketList['counts']>(
    `
    SELECT count(*)::int AS all,
      count(*) FILTER (WHERE status = 'open')::int AS open,
      count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
      count(*) FILTER (WHERE status = 'resolved')::int AS resolved
    FROM tickets
    WHERE strpos(lower(concat_ws(' ', number::text, subject,
      customer_name, customer_email, description)), lower($1)) > 0
  `,
    [search],
  );
  return { tickets: result.rows.map(toTicket), counts: counts.rows[0] };
}

export async function getTicket(db: PGlite, id: string): Promise<TicketDetail> {
  const result = await db.query<TicketRow>('SELECT * FROM tickets WHERE id = $1', [id]);
  if (!result.rows[0]) throw new HttpError(404, 'NOT_FOUND', 'This request could not be found.');
  const events = await db.query<EventRow>(
    'SELECT * FROM ticket_events WHERE ticket_id = $1 ORDER BY id',
    [id],
  );
  const asset = result.rows[0].asset_id
    ? await db.query<AssetSummary>(
        'SELECT id, asset_tag AS "assetTag", name, status FROM assets WHERE id=$1',
        [result.rows[0].asset_id],
      )
    : { rows: [] };
  return {
    asset: asset.rows[0] ?? null,
    ticket: toTicket(result.rows[0]),
    investigation: result.rows[0].investigation,
    diagnosticReport: result.rows[0].diagnostic_report,
    events: events.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      body: row.body,
      actor: row.actor,
      createdAt: row.created_at.toISOString(),
    })),
  };
}

export async function createTicket(db: PGlite, input: NewTicket): Promise<TicketDetail> {
  const id = randomUUID();
  // Either both records are saved, or neither is: that is a transaction.
  await db.transaction(async (tx) => {
    if (
      input.assetId &&
      !(await tx.query('SELECT id FROM assets WHERE id=$1', [input.assetId])).rows.length
    )
      throw new HttpError(400, 'ASSET_NOT_FOUND', 'Choose an asset that exists in your inventory.');
    await tx.query(
      `
      INSERT INTO tickets (id, customer_name, customer_email, subject, description, category, asset_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
      [
        id,
        input.customerName,
        input.customerEmail,
        input.subject,
        input.description,
        input.category,
        input.assetId ?? null,
      ],
    );
    await tx.query(
      `
      INSERT INTO ticket_events (ticket_id, kind, body, actor)
      VALUES ($1, 'created', 'Request submitted.', $2)
    `,
      [id, input.customerName],
    );
  });
  return getTicket(db, id);
}

export async function updateTicket(
  db: PGlite,
  id: string,
  update: TicketUpdate,
): Promise<TicketDetail> {
  await db.transaction(async (tx) => {
    const existing = await tx.query<TicketRow>('SELECT * FROM tickets WHERE id = $1', [id]);
    const current = existing.rows[0];
    if (!current) throw new HttpError(404, 'NOT_FOUND', 'This request could not be found.');
    let linkedAsset: AssetSummary | undefined;
    if (update.assetId) {
      linkedAsset = (
        await tx.query<AssetSummary>(
          'SELECT id, asset_tag AS "assetTag", name, status FROM assets WHERE id=$1',
          [update.assetId],
        )
      ).rows[0];
      if (!linkedAsset)
        throw new HttpError(
          400,
          'ASSET_NOT_FOUND',
          'Choose an asset that exists in your inventory.',
        );
    }
    // A stale browser must not silently overwrite another staff member's change.
    const result = await tx.query<TicketRow>(
      `
      UPDATE tickets SET status = COALESCE($2, status), priority = COALESCE($3, priority),
        resolved_at = CASE WHEN $2::text IS NULL OR $2 = status THEN resolved_at
          WHEN $2 = 'resolved' THEN clock_timestamp() ELSE NULL END,
        asset_id = CASE WHEN $5::boolean THEN $6::uuid ELSE asset_id END,
        version = version + 1, updated_at = clock_timestamp()
      WHERE id = $1 AND version = $4 RETURNING *
    `,
      [
        id,
        update.status ?? null,
        update.priority ?? null,
        update.version,
        update.assetId !== undefined,
        update.assetId ?? null,
      ],
    );
    if (!result.rows.length) {
      throw new HttpError(
        409,
        'VERSION_CONFLICT',
        'This request changed elsewhere. Refresh it and try again.',
      );
    }
    const changes: [string, string][] = [];
    if (update.status && update.status !== current.status) {
      changes.push([
        'status',
        `Status changed from ${statusLabels[current.status]} to ${statusLabels[update.status]}.`,
      ]);
    }
    if (update.priority && update.priority !== current.priority) {
      changes.push([
        'priority',
        `Priority changed from ${current.priority} to ${update.priority}.`,
      ]);
    }
    if (update.assetId !== undefined && update.assetId !== current.asset_id) {
      changes.push([
        'note',
        linkedAsset
          ? `Linked asset: ${linkedAsset.assetTag} — ${linkedAsset.name}.`
          : 'Asset link removed.',
      ]);
    }
    for (const [kind, body] of changes) {
      await tx.query(
        `INSERT INTO ticket_events (ticket_id, kind, body, actor, new_status)
        VALUES ($1, $2, $3, 'Demo staff', $4)`,
        [id, kind, body, kind === 'status' ? update.status : null],
      );
    }
  });
  return getTicket(db, id);
}

export async function addNote(db: PGlite, id: string, body: string): Promise<TicketDetail> {
  await db.transaction(async (tx) => {
    const result = await tx.query(
      `UPDATE tickets SET updated_at = clock_timestamp(),
      version = version + 1 WHERE id = $1 RETURNING id`,
      [id],
    );
    if (!result.rows.length)
      throw new HttpError(404, 'NOT_FOUND', 'This request could not be found.');
    await tx.query(
      `INSERT INTO ticket_events (ticket_id, kind, body, actor)
      VALUES ($1, 'note', $2, 'Demo staff')`,
      [id, body],
    );
  });
  return getTicket(db, id);
}

// Column names are chosen in code, never taken from request data.
export async function saveEvidence(
  db: PGlite,
  id: string,
  version: number,
  evidence:
    | { kind: 'investigation'; value: Investigation }
    | { kind: 'diagnostic'; value: DiagnosticReport },
): Promise<TicketDetail> {
  const column = evidence.kind === 'investigation' ? 'investigation' : 'diagnostic_report';
  await db.transaction(async (tx) => {
    const existing = await tx.query('SELECT id FROM tickets WHERE id = $1', [id]);
    if (!existing.rows.length)
      throw new HttpError(404, 'NOT_FOUND', 'This request could not be found.');
    const result = await tx.query(
      `UPDATE tickets SET ${column} = $2::jsonb,
      version = version + 1, updated_at = clock_timestamp()
      WHERE id = $1 AND version = $3 RETURNING id`,
      [id, JSON.stringify(evidence.value), version],
    );
    if (!result.rows.length)
      throw new HttpError(
        409,
        'VERSION_CONFLICT',
        'This request changed elsewhere. Your draft was not saved. Review the latest version before retrying.',
      );
    const body =
      evidence.kind === 'investigation'
        ? `Investigation saved. Verification: ${evidence.value.verificationStatus}.`
        : `Diagnostic report attached (${evidence.value.source}; ${evidence.value.checks.length} checks).`;
    await tx.query(
      `INSERT INTO ticket_events (ticket_id, kind, body, actor)
      VALUES ($1, 'note', $2, 'Demo staff')`,
      [id, body],
    );
  });
  return getTicket(db, id);
}
