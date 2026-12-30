import type { PGlite } from '@electric-sql/pglite';
import { z } from 'zod';
import type { DashboardData } from '../shared/dashboard.js';
import { assetStatuses } from '../shared/assets.js';
import { priorities } from '../shared/tickets.js';

export const dashboardQuerySchema = z
  .object({ days: z.enum(['7', '30', '90']).default('30') })
  .strict();

// Aggregations run against the whole database, not the inbox's 200-row page.
export async function getDashboard(
  db: PGlite,
  days: number,
  now = new Date(),
): Promise<DashboardData> {
  const asOf = now.toISOString();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + 1),
  );
  const since = start.toISOString();
  return db.transaction(async (tx) => {
    const tickets = (
      await tx.query<DashboardData['tickets']>(
        `SELECT count(*)::int AS total,
      count(*) FILTER (WHERE status='open')::int AS open,
      count(*) FILTER (WHERE status='in_progress')::int AS "inProgress",
      count(*) FILTER (WHERE status='resolved')::int AS resolved,
      count(*) FILTER (WHERE status<>'resolved')::int AS active,
      count(*) FILTER (WHERE status<>'resolved' AND priority='high')::int AS "highPriority",
      count(*) FILTER (WHERE status<>'resolved' AND created_at <= $1::timestamptz - interval '72 hours')::int AS aged,
      count(*) FILTER (WHERE asset_id IS NOT NULL)::int AS "linkedToAssets",
      count(*) FILTER (WHERE status='resolved' AND resolved_at IS NULL)::int AS "resolvedWithoutTimestamp",
      avg(extract(epoch FROM (resolved_at-created_at))/3600) FILTER
        (WHERE status='resolved' AND resolved_at BETWEEN $2::timestamptz AND $1::timestamptz AND resolved_at>=created_at)::float8 AS "averageResolutionHours",
      count(*) FILTER (WHERE status='resolved' AND resolved_at BETWEEN $2::timestamptz AND $1::timestamptz AND resolved_at>=created_at)::int AS "resolutionSample"
      FROM tickets`,
        [asOf, since],
      )
    ).rows[0];
    const created = (
      await tx.query<{ date: string; count: number }>(
        `SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS date,count(*)::int AS count
      FROM tickets WHERE created_at BETWEEN $1::timestamptz AND $2::timestamptz GROUP BY 1`,
        [since, asOf],
      )
    ).rows;
    const resolved = (
      await tx.query<{ date: string; count: number }>(
        `SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS date,count(*)::int AS count
      FROM ticket_events WHERE kind='status' AND new_status='resolved' AND created_at BETWEEN $1::timestamptz AND $2::timestamptz GROUP BY 1`,
        [since, asOf],
      )
    ).rows;
    const createdMap = new Map(created.map((row) => [row.date, row.count]));
    const resolvedMap = new Map(resolved.map((row) => [row.date, row.count]));
    const trend = Array.from({ length: days }, (_, index) => {
      const date = new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10);
      return { date, created: createdMap.get(date) ?? 0, resolved: resolvedMap.get(date) ?? 0 };
    });
    const priorityRows = (
      await tx.query<{ priority: string; count: number }>(
        "SELECT priority,count(*)::int AS count FROM tickets WHERE status<>'resolved' GROUP BY priority",
      )
    ).rows;
    const age = (
      await tx.query<{
        underDay: number;
        oneToThree: number;
        threeToSeven: number;
        overWeek: number;
      }>(
        `SELECT
      count(*) FILTER (WHERE created_at > $1::timestamptz-interval '24 hours')::int AS "underDay",
      count(*) FILTER (WHERE created_at <= $1::timestamptz-interval '24 hours' AND created_at > $1::timestamptz-interval '72 hours')::int AS "oneToThree",
      count(*) FILTER (WHERE created_at <= $1::timestamptz-interval '72 hours' AND created_at > $1::timestamptz-interval '168 hours')::int AS "threeToSeven",
      count(*) FILTER (WHERE created_at <= $1::timestamptz-interval '168 hours')::int AS "overWeek"
      FROM tickets WHERE status<>'resolved'`,
        [asOf],
      )
    ).rows[0];
    const evidence = (
      await tx.query<DashboardData['evidence']>(`SELECT
      count(*) FILTER (WHERE investigation IS NOT NULL)::int AS worksheets,
      count(*) FILTER (WHERE investigation->>'verificationStatus'='passed')::int AS verified,
      count(*) FILTER (WHERE investigation->>'verificationStatus'='failed')::int AS failed,
      count(*) FILTER (WHERE COALESCE(investigation->>'verificationStatus','not_tested')='not_tested')::int AS "notTested",
      count(*) FILTER (WHERE diagnostic_report->>'source'='live')::int AS "liveReports",
      count(*) FILTER (WHERE diagnostic_report->>'source'='demo-fixture')::int AS "simulatedReports",
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(diagnostic_report->'checks','[]'::jsonb)) c WHERE c->>'status' IN ('warning','error')))::int AS "reportsWithWarnings",
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(diagnostic_report->'checks','[]'::jsonb)) c WHERE c->>'status'='unavailable'))::int AS "reportsWithUnavailable"
      FROM tickets`)
    ).rows[0];
    const assets = (
      await tx.query<Omit<DashboardData['assets'], 'byStatus'>>(
        `SELECT count(*)::int AS total,
      count(*) FILTER (WHERE status='in_use')::int AS "inUse", count(*) FILTER (WHERE status='in_stock')::int AS "inStock",
      count(*) FILTER (WHERE status='maintenance')::int AS maintenance, count(*) FILTER (WHERE status='retired')::int AS retired,
      count(*) FILTER (WHERE status<>'retired' AND warranty_expires_on BETWEEN $1::date AND $1::date+30)::int AS "warrantyDue",
      count(*) FILTER (WHERE status<>'retired' AND warranty_expires_on<$1::date)::int AS "warrantyExpired",
      count(*) FILTER (WHERE status<>'retired' AND warranty_expires_on IS NULL)::int AS "warrantyUnknown"
      FROM assets`,
        [asOf.slice(0, 10)],
      )
    ).rows[0];
    const statusCount = {
      in_stock: assets.inStock,
      in_use: assets.inUse,
      maintenance: assets.maintenance,
      retired: assets.retired,
    };
    const attention = (
      await tx.query<DashboardData['attention'][number]>(
        `SELECT t.id,t.number,t.subject,t.status,t.priority,
      greatest(0,extract(epoch FROM ($1::timestamptz-t.created_at))/3600)::float8 AS "ageHours",a.asset_tag AS "assetTag"
      FROM tickets t LEFT JOIN assets a ON a.id=t.asset_id WHERE t.status<>'resolved'
      ORDER BY CASE t.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,t.created_at,t.number LIMIT 5`,
        [asOf],
      )
    ).rows;
    const warranty = (
      await tx.query<DashboardData['warranty'][number]>(
        `SELECT id,asset_tag AS "assetTag",name,status,assigned_to AS "assignedTo",to_char(warranty_expires_on,'YYYY-MM-DD') AS "warrantyExpiresOn"
      FROM assets WHERE status<>'retired' AND warranty_expires_on <= $1::date+30 ORDER BY warranty_expires_on,asset_tag LIMIT 5`,
        [asOf.slice(0, 10)],
      )
    ).rows;
    return {
      asOf,
      days,
      since,
      tickets,
      trend,
      evidence,
      attention,
      warranty,
      assets: {
        ...assets,
        byStatus: assetStatuses.map((status) => ({ status, count: statusCount[status] })),
      },
      priorities: [...priorities].reverse().map((priority) => ({
        priority,
        count: priorityRows.find((row) => row.priority === priority)?.count ?? 0,
      })),
      aging: [
        { label: 'Under 1 day', count: age.underDay },
        { label: '1–3 days', count: age.oneToThree },
        { label: '3–7 days', count: age.threeToSeven },
        { label: '7+ days', count: age.overWeek },
      ],
    };
  });
}
