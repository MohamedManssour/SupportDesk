import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Download, Monitor, Plus, RefreshCw, Search, X } from 'lucide-react';
import {
  assetTypes,
  assetStatuses,
  assetConditions,
  assetStatusLabels,
  type Asset,
  type AssetInput,
  type AssetDetail,
  type AssetList,
  type AssetStatus,
  type AssetSummary,
} from '../shared/assets';
import { ticketReference } from '../shared/tickets';
import { api, errorMessage } from './api';
import { formatDate, StatusBadge } from './TicketPanel';

const blank: AssetInput = {
  assetTag: '',
  name: '',
  type: 'laptop',
  model: '',
  serialNumber: '',
  assignedTo: '',
  location: '',
  status: 'in_stock',
  condition: 'good',
  purchasedOn: null,
  warrantyExpiresOn: null,
  notes: '',
};
const label = (value: string) =>
  value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

function AssetForm({
  asset,
  onClose,
  onSaved,
}: {
  asset?: Asset;
  onClose: () => void;
  onSaved: (value: AssetDetail) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<AssetInput>(() =>
    asset
      ? (Object.fromEntries(
          Object.keys(blank).map((key) => [key, asset[key as keyof AssetInput]]),
        ) as unknown as AssetInput)
      : { ...blank },
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);
  const change = <K extends keyof AssetInput>(key: K, value: AssetInput[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      onSaved(
        asset
          ? await api.updateAsset(asset.id, asset.version, values)
          : await api.createAsset(values),
      );
    } catch (error) {
      setError(errorMessage(error));
      setSaving(false);
    }
  }
  return (
    <dialog
      className="request-dialog asset-dialog"
      ref={dialog}
      aria-labelledby="asset-form-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <div className="dialog-heading">
        <div>
          <p className="eyebrow">ASSET REGISTER</p>
          <h2 id="asset-form-title">{asset ? 'Edit equipment' : 'Register equipment'}</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Close asset form"
          onClick={onClose}
          disabled={saving}
        >
          <X size={20} />
        </button>
      </div>
      <p className="muted">Use fictional equipment and assignments in this practice workspace.</p>
      <form onSubmit={submit}>
        <fieldset disabled={saving} className="asset-fields">
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="asset-tag">Asset tag</label>
              <input
                id="asset-tag"
                autoFocus
                required
                minLength={2}
                maxLength={30}
                pattern="[A-Za-z0-9][A-Za-z0-9-]{1,29}"
                placeholder="LAB-LAP-01"
                value={values.assetTag}
                onChange={(e) => change('assetTag', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="asset-type">Equipment type</label>
              <select
                id="asset-type"
                value={values.type}
                onChange={(e) => change('type', e.target.value as AssetInput['type'])}
              >
                {assetTypes.map((type) => (
                  <option key={type} value={type}>
                    {label(type)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="asset-name">Asset name</label>
            <input
              id="asset-name"
              required
              minLength={2}
              maxLength={100}
              placeholder="Support team laptop"
              value={values.name}
              onChange={(e) => change('name', e.target.value)}
            />
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="asset-model">Model</label>
              <input
                id="asset-model"
                maxLength={100}
                value={values.model}
                onChange={(e) => change('model', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="asset-serial">Serial number</label>
              <input
                id="asset-serial"
                maxLength={80}
                value={values.serialNumber}
                onChange={(e) => change('serialNumber', e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="asset-status">Asset status</label>
              <select
                id="asset-status"
                value={values.status}
                onChange={(e) => change('status', e.target.value as AssetStatus)}
              >
                {assetStatuses.map((status) => (
                  <option key={status} value={status}>
                    {assetStatusLabels[status]}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="asset-condition">Condition</label>
              <select
                id="asset-condition"
                value={values.condition}
                onChange={(e) => change('condition', e.target.value as AssetInput['condition'])}
              >
                {assetConditions.map((condition) => (
                  <option key={condition} value={condition}>
                    {label(condition)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="asset-person">Assigned person or team</label>
              <input
                id="asset-person"
                maxLength={100}
                minLength={values.status === 'in_use' ? 2 : undefined}
                required={values.status === 'in_use'}
                placeholder="Required when in use"
                value={values.assignedTo}
                onChange={(e) => change('assignedTo', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="asset-location">Location</label>
              <input
                id="asset-location"
                maxLength={100}
                placeholder="Training room"
                value={values.location}
                onChange={(e) => change('location', e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="asset-purchased">Purchase date</label>
              <input
                id="asset-purchased"
                type="date"
                value={values.purchasedOn ?? ''}
                onChange={(e) => change('purchasedOn', e.target.value || null)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="asset-warranty">Warranty expiry</label>
              <input
                id="asset-warranty"
                type="date"
                min={values.purchasedOn ?? undefined}
                value={values.warrantyExpiresOn ?? ''}
                onChange={(e) => change('warrantyExpiresOn', e.target.value || null)}
              />
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="asset-notes">Asset notes</label>
            <textarea
              id="asset-notes"
              rows={3}
              maxLength={2000}
              value={values.notes}
              onChange={(e) => change('notes', e.target.value)}
            />
          </div>
        </fieldset>
        {error && (
          <p className="error-box" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="button primary" disabled={saving}>
            {saving ? 'Saving…' : asset ? 'Save asset changes' : 'Register asset'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function AssetManager({
  focus,
  onTicket,
  onCreateTicket,
}: {
  focus: { id: string; tag: string } | null;
  onTicket: (id: string, number: number) => void;
  onCreateTicket: (asset: AssetSummary) => void;
}) {
  const [search, setSearch] = useState(focus?.tag ?? '');
  const [status, setStatus] = useState<AssetStatus | ''>('');
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState<AssetList>({ assets: [], total: 0, offset: 0, limit: 50 });
  const [selectedId, setSelectedId] = useState<string | null>(focus?.id ?? null);
  const [detail, setDetail] = useState<AssetDetail | null>(null);
  const [modal, setModal] = useState<'new' | 'edit' | null>(null);
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .assets(search, status, offset, controller.signal)
        .then((result) => {
          setList(result);
          setError('');
          setSelectedId((id) => id ?? result.assets[0]?.id ?? null);
        })
        .catch((error) => {
          if (!controller.signal.aborted) setError(errorMessage(error));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, status, offset, tick]);
  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    const controller = new AbortController();
    api
      .asset(selectedId, controller.signal)
      .then(setDetail)
      .catch((error) => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      });
    return () => controller.abort();
  }, [selectedId, tick]);
  const selected = detail?.asset.id === selectedId ? detail : null;
  const exportQuery = new URLSearchParams({ search });
  if (status) exportQuery.set('status', status);
  function saved(value: AssetDetail) {
    setModal(null);
    setDetail(value);
    setSearch('');
    setStatus('');
    setOffset(0);
    setSelectedId(value.asset.id);
    setTick((n) => n + 1);
    setNotice(`${value.asset.assetTag} saved.`);
  }
  return (
    <div className="asset-manager">
      <div className="page-heading">
        <div>
          <p className="eyebrow">EQUIPMENT & ASSIGNMENTS</p>
          <h1>Know your equipment.</h1>
          <p className="muted">Track ownership, condition, warranty dates and related requests.</p>
        </div>
        <button className="button primary" onClick={() => setModal('new')}>
          <Plus size={17} />
          Add asset
        </button>
      </div>
      {error && (
        <div className="error-box" role="alert">
          {error}
          <button className="button secondary small" onClick={() => setTick((n) => n + 1)}>
            Retry assets
          </button>
        </div>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <div className="inventory-toolbar">
        <div className="search-box">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search assets"
            placeholder="Search tags, people or equipment…"
            maxLength={200}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setOffset(0);
              setSelectedId(null);
            }}
          />
        </div>
        <select
          aria-label="Filter assets by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as AssetStatus | '');
            setOffset(0);
            setSelectedId(null);
          }}
        >
          <option value="">All statuses</option>
          {assetStatuses.map((status) => (
            <option key={status} value={status}>
              {assetStatusLabels[status]}
            </option>
          ))}
        </select>
        <button
          className="icon-button"
          aria-label="Refresh assets"
          onClick={() => setTick((n) => n + 1)}
        >
          <RefreshCw size={17} className={loading ? 'spin' : ''} />
        </button>
        <a
          className="button secondary small"
          href={`/api/assets/export.csv?${exportQuery}`}
          download
        >
          <Download size={15} />
          Export CSV
        </a>
      </div>
      <div className="inventory-layout">
        <section className="inventory-table-panel" aria-label="Asset inventory" aria-busy={loading}>
          <div className="inventory-count">
            <strong>
              {list.total} {list.total === 1 ? 'asset' : 'assets'}
            </strong>
            <span>Matching current filters</span>
          </div>
          <div className="table-scroll">
            <table className="asset-table">
              <thead>
                <tr>
                  <th>Equipment</th>
                  <th>Assignment</th>
                  <th>Status</th>
                  <th>Active requests</th>
                </tr>
              </thead>
              <tbody>
                {list.assets.map((asset) => (
                  <tr key={asset.id} className={asset.id === selectedId ? 'selected' : ''}>
                    <td>
                      <button
                        className="asset-table-link"
                        aria-label={`Open asset ${asset.assetTag}`}
                        onClick={() => setSelectedId(asset.id)}
                      >
                        <strong>{asset.assetTag}</strong>
                        <span>{asset.name}</span>
                        <small>{label(asset.type)}</small>
                      </button>
                    </td>
                    <td>
                      {asset.assignedTo || 'Unassigned'}
                      <small>{asset.location || 'No location recorded'}</small>
                    </td>
                    <td>
                      <span className={`asset-status ${asset.status}`}>
                        {assetStatusLabels[asset.status]}
                      </span>
                    </td>
                    <td>
                      <span className="count-pill">{asset.activeTickets}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.assets.length && (
            <div className="panel-empty">
              <Monitor size={28} />
              <h3>{loading ? 'Loading inventory…' : 'No equipment here yet'}</h3>
              <p>
                {search || status
                  ? 'Adjust the filters to see more equipment.'
                  : 'Register a fictional laptop or printer to start linking support requests.'}
              </p>
            </div>
          )}
          <div className="inventory-pagination">
            <span>
              {list.total
                ? `${list.offset + 1}–${Math.min(list.offset + list.assets.length, list.total)} of ${list.total}`
                : '0 results'}
            </span>
            <div>
              <button
                className="button secondary small"
                disabled={loading || !offset}
                onClick={() => {
                  setOffset((n) => Math.max(0, n - 50));
                  setSelectedId(null);
                }}
              >
                Previous
              </button>
              <button
                className="button secondary small"
                disabled={loading || offset + 50 >= list.total}
                onClick={() => {
                  setOffset((n) => n + 50);
                  setSelectedId(null);
                }}
              >
                Next
              </button>
            </div>
          </div>
        </section>
        <aside className="asset-detail" aria-label="Asset details">
          {selected ? (
            <>
              <div className="asset-detail-heading">
                <span className="equipment-icon">
                  <Monitor size={23} />
                </span>
                <span className={`asset-status ${selected.asset.status}`}>
                  {assetStatusLabels[selected.asset.status]}
                </span>
              </div>
              <p className="eyebrow">{selected.asset.assetTag}</p>
              <h2>{selected.asset.name}</h2>
              <p className="muted">
                {label(selected.asset.type)}
                {selected.asset.model && ` · ${selected.asset.model}`}
              </p>
              <button className="button secondary small" onClick={() => setModal('edit')}>
                Edit asset
              </button>
              <dl className="asset-facts">
                {[
                  ['Assigned to', selected.asset.assignedTo || 'Unassigned'],
                  ['Location', selected.asset.location || 'Not recorded'],
                  ['Condition', label(selected.asset.condition)],
                  ['Serial number', selected.asset.serialNumber || 'Not recorded'],
                  ['Purchased', selected.asset.purchasedOn || 'Not recorded'],
                  ['Warranty expires', selected.asset.warrantyExpiresOn || 'Not recorded'],
                ].map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {selected.asset.notes && <p className="asset-note">{selected.asset.notes}</p>}
              <div className="panel-heading">
                <h3>Linked requests</h3>
                <span className="count-pill">{selected.ticketCount}</span>
              </div>
              <button className="text-button" onClick={() => onCreateTicket(selected.asset)}>
                <Plus size={14} />
                Create linked request
              </button>
              <ul className="asset-linked-tickets">
                {selected.tickets.map((ticket) => (
                  <li key={ticket.id}>
                    <button onClick={() => onTicket(ticket.id, ticket.number)}>
                      <span>
                        {ticketReference(ticket.number)}
                        <ArrowUpRight size={13} />
                      </span>
                      <strong>{ticket.subject}</strong>
                      <StatusBadge status={ticket.status} />
                    </button>
                  </li>
                ))}
              </ul>
              {!selected.tickets.length && (
                <p className="chart-note">No requests are linked to this equipment.</p>
              )}
              {selected.ticketCount > 50 && (
                <p className="chart-note">Showing the 50 most recent linked requests.</p>
              )}
              <h3>Asset activity</h3>
              <ol className="asset-activity">
                {selected.events.map((event) => (
                  <li key={event.id}>
                    <p>{event.body}</p>
                    <time dateTime={event.createdAt}>{formatDate(event.createdAt)}</time>
                  </li>
                ))}
              </ol>
              <p className="chart-note">
                Latest 20 updates. This local log has no verified staff identity. Retire equipment
                using its status to keep its history.
              </p>
            </>
          ) : (
            <div className="panel-empty">
              <Monitor size={32} />
              <h3>Select an asset</h3>
              <p>See its assignment, warranty and support history.</p>
            </div>
          )}
        </aside>
      </div>
      {modal && (
        <AssetForm
          asset={modal === 'edit' ? selected?.asset : undefined}
          onClose={() => setModal(null)}
          onSaved={saved}
        />
      )}
    </div>
  );
}
