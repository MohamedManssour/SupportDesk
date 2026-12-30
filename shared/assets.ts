import type { Ticket } from './tickets.js';

export const assetTypes = ['laptop', 'desktop', 'monitor', 'printer', 'network', 'other'] as const;
export const assetStatuses = ['in_stock', 'in_use', 'maintenance', 'retired'] as const;
export const assetConditions = ['good', 'fair', 'needs_repair', 'unknown'] as const;
export type AssetStatus = (typeof assetStatuses)[number];
export const assetStatusLabels: Record<AssetStatus, string> = {
  in_stock: 'In stock',
  in_use: 'In use',
  maintenance: 'Maintenance',
  retired: 'Retired',
};
export interface AssetInput {
  assetTag: string;
  name: string;
  type: (typeof assetTypes)[number];
  model: string;
  serialNumber: string;
  assignedTo: string;
  location: string;
  status: AssetStatus;
  condition: (typeof assetConditions)[number];
  purchasedOn: string | null;
  warrantyExpiresOn: string | null;
  notes: string;
}
export interface Asset extends AssetInput {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}
export type AssetSummary = Pick<Asset, 'id' | 'assetTag' | 'name' | 'status'>;
export interface AssetList {
  assets: (Asset & { activeTickets: number })[];
  total: number;
  offset: number;
  limit: number;
}
export interface AssetDetail {
  asset: Asset;
  tickets: Pick<Ticket, 'id' | 'number' | 'subject' | 'status' | 'priority'>[];
  ticketCount: number;
  events: { id: number; body: string; createdAt: string }[];
}
