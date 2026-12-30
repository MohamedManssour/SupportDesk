import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { z } from 'zod';
import {
  assetTypes,
  assetStatuses,
  assetConditions,
  type Asset,
  type AssetInput,
  type AssetList,
  type AssetDetail,
} from '../shared/assets.js';
import { HttpError } from './errors.js';

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const time = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  }, 'Use a real calendar date.')
  .nullable()
  .default(null);
export const assetSchema = z
  .object({
    assetTag: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9][A-Z0-9-]{1,29}$/,
        'Use 2–30 letters, numbers or hyphens for the asset tag.',
      ),
    name: z.string().trim().min(2).max(100),
    type: z.enum(assetTypes),
    model: z.string().trim().max(100).default(''),
    serialNumber: z.string().trim().max(80).default(''),
    assignedTo: z.string().trim().max(100).default(''),
    location: z.string().trim().max(100).default(''),
    status: z.enum(assetStatuses),
    condition: z.enum(assetConditions),
    purchasedOn: date,
    warrantyExpiresOn: date,
    notes: z.string().trim().max(2000).default(''),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.status === 'in_use' && value.assignedTo.length < 2)
      ctx.addIssue({
        code: 'custom',
        path: ['assignedTo'],
        message: 'An asset in use needs an assigned person or team.',
      });
    if (value.purchasedOn && value.warrantyExpiresOn && value.warrantyExpiresOn < value.purchasedOn)
      ctx.addIssue({
        code: 'custom',
        path: ['warrantyExpiresOn'],
        message: 'Warranty expiry cannot be before purchase.',
      });
  });
export const assetUpdateSchema = z
  .object({ version: z.number().int().positive(), asset: assetSchema })
  .strict();
export const assetQuerySchema = z
  .object({
    search: z.string().trim().max(200).default(''),
    status: z.enum(assetStatuses).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).max(1000000).default(0),
  })
  .strict();
type Query = z.infer<typeof assetQuerySchema>;
const columns = `a.id, a.asset_tag AS "assetTag", a.name, a.type, a.model, a.serial_number AS "serialNumber",
  a.assigned_to AS "assignedTo", a.location, a.status, a.condition,
  to_char(a.purchased_on,'YYYY-MM-DD') AS "purchasedOn", to_char(a.warranty_expires_on,'YYYY-MM-DD') AS "warrantyExpiresOn",
  a.notes, a.version, a.created_at AS "createdAt", a.updated_at AS "updatedAt"`;
type Row = Omit<Asset, 'createdAt' | 'updatedAt'> & { createdAt: Date; updatedAt: Date };
const mapAsset = (row: Row): Asset => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});
const matches = `($1::text IS NULL OR a.status=$1) AND strpos(lower(concat_ws(' ', a.asset_tag, a.name, a.model, a.serial_number, a.assigned_to, a.location)), lower($2)) > 0`;

export async function listAssets(db: PGlite, query: Query): Promise<AssetList> {
  const rows = await db.query<Row & { activeTickets: number }>(
    `SELECT ${columns},
    (SELECT count(*)::int FROM tickets t WHERE t.asset_id=a.id AND t.status <> 'resolved') AS "activeTickets"
    FROM assets a WHERE ${matches} ORDER BY a.asset_tag LIMIT $3 OFFSET $4`,
    [query.status ?? null, query.search, query.limit, query.offset],
  );
  const total = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM assets a WHERE ${matches}`,
    [query.status ?? null, query.search],
  );
  return {
    assets: rows.rows.map((row) => ({ ...mapAsset(row), activeTickets: row.activeTickets })),
    total: total.rows[0].count,
    offset: query.offset,
    limit: query.limit,
  };
}

export async function getAsset(db: PGlite, id: string): Promise<AssetDetail> {
  const result = await db.query<Row>(`SELECT ${columns} FROM assets a WHERE id=$1`, [id]);
  if (!result.rows[0])
    throw new HttpError(404, 'ASSET_NOT_FOUND', 'This asset could not be found.');
  const tickets = await db.query<AssetDetail['tickets'][number]>(
    `SELECT id,number,subject,status,priority FROM tickets WHERE asset_id=$1 ORDER BY created_at DESC LIMIT 50`,
    [id],
  );
  const count = await db.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM tickets WHERE asset_id=$1',
    [id],
  );
  const events = await db.query<{ id: number; body: string; created_at: Date }>(
    'SELECT * FROM asset_events WHERE asset_id=$1 ORDER BY id DESC LIMIT 20',
    [id],
  );
  return {
    asset: mapAsset(result.rows[0]),
    tickets: tickets.rows,
    ticketCount: count.rows[0].count,
    events: events.rows.map((event) => ({
      id: event.id,
      body: event.body,
      createdAt: event.created_at.toISOString(),
    })),
  };
}
const values = (input: AssetInput) => [
  input.assetTag,
  input.name,
  input.type,
  input.model,
  input.serialNumber,
  input.assignedTo,
  input.location,
  input.status,
  input.condition,
  input.purchasedOn,
  input.warrantyExpiresOn,
  input.notes,
];
function rethrowAssetError(error: unknown): never {
  if (error && typeof error === 'object' && 'code' in error && error.code === '23505')
    throw new HttpError(
      409,
      'DUPLICATE_ASSET_TAG',
      'That asset tag already exists. Choose a unique tag.',
    );
  throw error;
}
export async function createAsset(db: PGlite, input: AssetInput): Promise<AssetDetail> {
  const id = randomUUID();
  try {
    await db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO assets (asset_tag,name,type,model,serial_number,assigned_to,location,status,condition,purchased_on,warranty_expires_on,notes,id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [...values(input), id],
      );
      await tx.query('INSERT INTO asset_events (asset_id,body) VALUES ($1,$2)', [
        id,
        `Asset registered as ${input.assetTag}. Status: ${input.status.replace('_', ' ')}.`,
      ]);
    });
  } catch (error) {
    rethrowAssetError(error);
  }
  return getAsset(db, id);
}
export async function updateAsset(
  db: PGlite,
  id: string,
  version: number,
  input: AssetInput,
): Promise<AssetDetail> {
  try {
    await db.transaction(async (tx) => {
      const current = (await tx.query<Row>(`SELECT ${columns} FROM assets a WHERE id=$1`, [id]))
        .rows[0];
      if (!current) throw new HttpError(404, 'ASSET_NOT_FOUND', 'This asset could not be found.');
      const updated = await tx.query(
        `UPDATE assets SET asset_tag=$1,name=$2,type=$3,model=$4,serial_number=$5,assigned_to=$6,location=$7,
        status=$8,condition=$9,purchased_on=$10,warranty_expires_on=$11,notes=$12,
        version=version+1,updated_at=clock_timestamp() WHERE id=$13 AND version=$14 RETURNING id`,
        [...values(input), id, version],
      );
      if (!updated.rows.length)
        throw new HttpError(
          409,
          'VERSION_CONFLICT',
          'This asset changed elsewhere. Your changes were not saved. Close this form, refresh the asset and review before editing again.',
        );
      const labels: Record<keyof AssetInput, string> = {
        assetTag: 'tag',
        name: 'name',
        type: 'type',
        model: 'model',
        serialNumber: 'serial number',
        assignedTo: 'assignment',
        location: 'location',
        status: 'status',
        condition: 'condition',
        purchasedOn: 'purchase date',
        warrantyExpiresOn: 'warranty date',
        notes: 'notes',
      };
      const changed = (Object.keys(labels) as (keyof AssetInput)[])
        .filter((key) => current[key] !== input[key])
        .map((key) => labels[key]);
      const body = changed.length
        ? `Updated ${changed.join(', ')}. Status: ${input.status.replace('_', ' ')}. Assigned to: ${input.assignedTo || 'unassigned'}.`
        : 'Asset reviewed; no fields changed.';
      await tx.query('INSERT INTO asset_events (asset_id,body) VALUES ($1,$2)', [id, body]);
    });
  } catch (error) {
    rethrowAssetError(error);
  }
  return getAsset(db, id);
}

// Quote CSV fields and neutralise spreadsheet formulas in untrusted text.
export function csvCell(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = /^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export async function exportAssets(db: PGlite, query: Query) {
  const rows = await db.query<Row>(
    `SELECT ${columns} FROM assets a WHERE ${matches} ORDER BY a.asset_tag`,
    [query.status ?? null, query.search],
  );
  const keys: (keyof AssetInput)[] = [
    'assetTag',
    'name',
    'type',
    'model',
    'serialNumber',
    'assignedTo',
    'location',
    'status',
    'condition',
    'purchasedOn',
    'warrantyExpiresOn',
    'notes',
  ];
  return (
    '\uFEFF' +
    [
      keys.map(csvCell).join(','),
      ...rows.rows.map((row) => keys.map((key) => csvCell(row[key])).join(',')),
    ].join('\r\n')
  );
}
