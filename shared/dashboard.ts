import type { AssetStatus, AssetSummary } from './assets.js';
import type { TicketPriority, TicketStatus } from './tickets.js';

export interface DashboardData {
  asOf: string;
  days: number;
  since: string;
  tickets: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    active: number;
    highPriority: number;
    aged: number;
    linkedToAssets: number;
    resolvedWithoutTimestamp: number;
    averageResolutionHours: number | null;
    resolutionSample: number;
  };
  trend: { date: string; created: number; resolved: number }[];
  priorities: { priority: TicketPriority; count: number }[];
  aging: { label: string; count: number }[];
  evidence: {
    worksheets: number;
    verified: number;
    failed: number;
    notTested: number;
    liveReports: number;
    simulatedReports: number;
    reportsWithWarnings: number;
    reportsWithUnavailable: number;
  };
  assets: {
    total: number;
    inUse: number;
    inStock: number;
    maintenance: number;
    retired: number;
    warrantyDue: number;
    warrantyExpired: number;
    warrantyUnknown: number;
    byStatus: { status: AssetStatus; count: number }[];
  };
  attention: {
    id: string;
    number: number;
    subject: string;
    status: TicketStatus;
    priority: TicketPriority;
    ageHours: number;
    assetTag: string | null;
  }[];
  warranty: (AssetSummary & { warrantyExpiresOn: string; assignedTo: string })[];
}
