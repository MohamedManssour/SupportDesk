import type { AssetDetail, AssetInput, AssetList, AssetStatus } from '../shared/assets';
import type { DashboardData } from '../shared/dashboard';
import type {
  ApiErrorBody,
  NewTicket,
  InvestigationUpdate,
  TicketDetail,
  TicketList,
  TicketStatus,
  TicketUpdate,
} from '../shared/tickets';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields?: Record<string, string[]>,
  ) {
    super(message);
  }
}

// fetch sends an HTTP request. await pauses this function until the response arrives.
async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (!response.ok) {
    const data = (await response.json()) as ApiErrorBody;
    throw new ApiError(data.error.message, response.status, data.error.fields);
  }
  return response.json() as Promise<T>;
}

export const api = {
  dashboard(days: number, signal?: AbortSignal) {
    return request<DashboardData>(`/api/dashboard?days=${days}`, { signal });
  },
  assets(search = '', status: AssetStatus | '' = '', offset = 0, signal?: AbortSignal, limit = 50) {
    const query = new URLSearchParams({ search, offset: String(offset), limit: String(limit) });
    if (status) query.set('status', status);
    return request<AssetList>(`/api/assets?${query}`, { signal });
  },
  asset(id: string, signal?: AbortSignal) {
    return request<AssetDetail>(`/api/assets/${id}`, { signal });
  },
  createAsset(asset: AssetInput) {
    return request<AssetDetail>('/api/assets', { method: 'POST', body: JSON.stringify(asset) });
  },
  updateAsset(id: string, version: number, asset: AssetInput) {
    return request<AssetDetail>(`/api/assets/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ version, asset }),
    });
  },
  list(status: TicketStatus | 'all', search: string, signal?: AbortSignal) {
    const query = new URLSearchParams({ search });
    if (status !== 'all') query.set('status', status);
    return request<TicketList>(`/api/tickets?${query}`, { signal });
  },
  detail(id: string, signal?: AbortSignal) {
    return request<TicketDetail>(`/api/tickets/${id}`, { signal });
  },
  create(input: NewTicket) {
    return request<TicketDetail>('/api/tickets', { method: 'POST', body: JSON.stringify(input) });
  },
  update(id: string, input: TicketUpdate) {
    return request<TicketDetail>(`/api/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  investigation(id: string, input: InvestigationUpdate) {
    return request<TicketDetail>(`/api/tickets/${id}/investigation`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  diagnostics(id: string, version: number, report: unknown) {
    return request<TicketDetail>(`/api/tickets/${id}/diagnostics`, {
      method: 'PUT',
      body: JSON.stringify({ version, report }),
    });
  },
  note(id: string, body: string) {
    return request<TicketDetail>(`/api/tickets/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },
};

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    const fieldMessages = Object.values(error.fields ?? {}).flat();
    return fieldMessages.length ? fieldMessages.join(' ') : error.message;
  }
  return 'Could not connect to the server. Check that SupportDesk is running and try again.';
}
