import type { AssetSummary } from './assets.js';
// These types describe the JSON contract shared by the browser and API.
export const statuses = ['open', 'in_progress', 'resolved'] as const;
export const priorities = ['low', 'normal', 'high'] as const;
export const categories = ['general', 'billing', 'booking', 'returns', 'technical'] as const;

export type TicketStatus = (typeof statuses)[number];
export type TicketPriority = (typeof priorities)[number];
export type TicketCategory = (typeof categories)[number];

export const statusLabels: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
};
export const categoryLabels: Record<TicketCategory, string> = {
  general: 'General enquiry',
  billing: 'Billing',
  booking: 'Booking',
  returns: 'Returns',
  technical: 'Technical support',
};

export interface Ticket {
  id: string;
  number: number;
  customerName: string;
  customerEmail: string;
  subject: string;
  description: string;
  category: TicketCategory;
  status: TicketStatus;
  priority: TicketPriority;
  version: number;
  createdAt: string;
  updatedAt: string;
  assetId: string | null;
  resolvedAt: string | null;
}

export interface TicketEvent {
  id: number;
  kind: 'created' | 'status' | 'priority' | 'note';
  body: string;
  actor: string;
  createdAt: string;
}

export interface TicketDetail {
  ticket: Ticket;
  events: TicketEvent[];
  investigation: Investigation | null;
  diagnosticReport: DiagnosticReport | null;
  asset: AssetSummary | null;
}
export interface TicketList {
  tickets: Ticket[];
  counts: Record<TicketStatus | 'all', number>;
}
export interface NewTicket {
  assetId?: string | null;
  customerName: string;
  customerEmail: string;
  subject: string;
  description: string;
  category: TicketCategory;
}
export interface TicketUpdate {
  assetId?: string | null;
  version: number;
  status?: TicketStatus;
  priority?: TicketPriority;
}
export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string[]> };
}
export const ticketReference = (number: number) => `SD-${number}`;

export interface Investigation {
  symptom: string;
  impact: string;
  stepsTried: string;
  findings: string;
  resolution: string;
  verification: string;
  userUpdate: string;
  verificationStatus: 'not_tested' | 'passed' | 'failed';
}
export interface InvestigationUpdate {
  version: number;
  investigation: Investigation;
}
export interface DiagnosticReport {
  schemaVersion: 1;
  source: 'live' | 'demo-fixture';
  collectedAt: string;
  deviceAlias: string;
  checks: {
    id: string;
    label: string;
    status: 'ok' | 'warning' | 'error' | 'unavailable';
    summary: string;
    details: string;
  }[];
}
export const emptyInvestigation: Investigation = {
  symptom: '',
  impact: '',
  stepsTried: '',
  findings: '',
  resolution: '',
  verification: '',
  userUpdate: '',
  verificationStatus: 'not_tested',
};
