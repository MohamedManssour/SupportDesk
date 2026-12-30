import { Dashboard } from './Dashboard';
import { AssetManager } from './AssetManager';
import type { AssetSummary } from '../shared/assets';
import { PracticeLibrary } from './PracticeLibrary';
import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  LayoutDashboard,
  Monitor,
  Check,
  CircleCheck,
  Clock3,
  Inbox,
  LoaderCircle,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  statusLabels,
  ticketReference,
  type TicketDetail,
  type TicketList,
  type TicketPriority,
  type TicketStatus,
  type TicketUpdate,
} from '../shared/tickets';
import { api, ApiError, errorMessage } from './api';
import { NewTicketDialog } from './NewTicketDialog';
import { StatusBadge, TicketPanel, formatDate } from './TicketPanel';

type Filter = TicketStatus | 'all';
const emptyList: TicketList = {
  tickets: [],
  counts: { all: 0, open: 0, in_progress: 0, resolved: 0 },
};
const navigation = [
  { key: 'all', label: 'All requests', Icon: Inbox },
  { key: 'open', label: 'Open', Icon: MessageSquareText },
  { key: 'in_progress', label: 'In progress', Icon: Clock3 },
  { key: 'resolved', label: 'Resolved', Icon: CircleCheck },
] as const;

export default function App() {
  // State is the browser's current view of data. PostgreSQL remains the source of truth.
  const [view, setView] = useState<'dashboard' | 'requests' | 'assets'>('dashboard');
  const [assetFocus, setAssetFocus] = useState<{ id: string; tag: string } | null>(null);
  const [newRequestAsset, setNewRequestAsset] = useState<AssetSummary | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [list, setList] = useState<TicketList>(emptyList);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  useEffect(() => {
    if (view !== 'requests') {
      setSearch('');
      setFilter('all');
    }
    setRefreshKey((n) => n + 1);
  }, [view]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingList(true);
    // Wait briefly while the user types; abort responses from an older search.
    const timeout = window.setTimeout(() => {
      api
        .list(filter, search, controller.signal)
        .then((result) => {
          setList(result);
          setSelectedId((current) =>
            result.tickets.some((ticket) => ticket.id === current)
              ? current
              : (result.tickets[0]?.id ?? null),
          );
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setError(errorMessage(error));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingList(false);
        });
    }, 180);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [filter, search, refreshKey]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setLoadingDetail(false);
      return;
    }
    const controller = new AbortController();
    setLoadingDetail(true);
    api
      .detail(selectedId, controller.signal)
      .then(setDetail)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });
    return () => controller.abort();
  }, [selectedId, refreshKey]);

  async function update(changes: Omit<TicketUpdate, 'version'>) {
    if (!detail || busy) return;
    const id = detail.ticket.id;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await api.update(id, { version: detail.ticket.version, ...changes });
      if (selectedRef.current === id) setDetail(updated);
      setNotice(`${ticketReference(updated.ticket.number)} updated.`);
      setRefreshKey((value) => value + 1);
    } catch (error) {
      setError(errorMessage(error));
      if (error instanceof ApiError && error.status === 409) setRefreshKey((value) => value + 1);
    } finally {
      setBusy(false);
    }
  }

  async function addNote(body: string) {
    if (!detail || busy) return false;
    const id = detail.ticket.id;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await api.note(id, body);
      if (selectedRef.current === id) setDetail(updated);
      setNotice('Internal note saved.');
      return true;
    } catch (error) {
      setError(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function created(result: TicketDetail) {
    setView('requests');
    setShowForm(false);
    setNewRequestAsset(null);
    setFilter('all');
    setSearch('');
    setSelectedId(result.ticket.id);
    setDetail(result);
    setError('');
    setNotice(`${ticketReference(result.ticket.number)} created successfully.`);
    setRefreshKey((value) => value + 1);
  }

  function openTicket(id: string, number: number) {
    setView('requests');
    setFilter('all');
    setSearch(String(number));
    setSelectedId(id);
    setRefreshKey((n) => n + 1);
  }
  function openAsset(id: string, tag: string) {
    setAssetFocus({ id, tag });
    setView('assets');
  }
  function openRequests() {
    setView('requests');
    setFilter('all');
    setSearch('');
    setRefreshKey((n) => n + 1);
  }
  function startRequest(asset: AssetSummary | null = null) {
    setNewRequestAsset(asset);
    setShowForm(true);
  }

  const selected = detail?.ticket.id === selectedId ? detail : null;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="SupportDesk home">
          <span className="brand-icon">
            <MessageSquareText size={23} />
          </span>
          <span>SupportDesk</span>
        </a>
        <div className="workspace-label">
          <span className="workspace-icon">D</span>
          <div>
            <strong>Demo workspace</strong>
            <span>IT support practice</span>
          </div>
        </div>
        <p className="nav-caption">WORKSPACE</p>
        <nav aria-label="Workspace navigation">
          <button
            className={`nav-item ${view === 'dashboard' ? 'active' : ''}`}
            aria-current={view === 'dashboard' ? 'page' : undefined}
            onClick={() => setView('dashboard')}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </button>
          <button
            className={`nav-item ${view === 'assets' ? 'active' : ''}`}
            aria-current={view === 'assets' ? 'page' : undefined}
            onClick={() => {
              setAssetFocus(null);
              setView('assets');
            }}
          >
            <Monitor size={18} />
            <span>Assets</span>
          </button>
        </nav>
        <p className="nav-caption request-caption">REQUESTS</p>
        <nav aria-label="Request filters">
          {navigation.map(({ key, label, Icon }) => (
            <button
              key={key}
              className={`nav-item ${view === 'requests' && filter === key ? 'active' : ''}`}
              onClick={() => {
                setView('requests');
                setFilter(key);
              }}
              aria-current={view === 'requests' && filter === key ? 'page' : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
              <span className="nav-count">{list.counts[key]}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-label">
            <span />
            Local learning demo
          </div>
          <p>Fictional cases. No login. Keep this workspace on your own computer.</p>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <span>
            Workspace <span className="separator">/</span>{' '}
            <strong>
              {view === 'dashboard' ? 'Dashboard' : view === 'assets' ? 'Assets' : 'Requests'}
            </strong>
          </span>
          <span className="staff-chip">
            <span>DS</span>Demo staff
          </span>
        </header>
        <div className="page-content">
          {view === 'dashboard' && (
            <Dashboard
              onRequests={openRequests}
              onTicket={openTicket}
              onAssets={() => {
                setAssetFocus(null);
                setView('assets');
              }}
              onAsset={openAsset}
              onCreate={() => startRequest()}
            />
          )}
          {view === 'assets' && (
            <AssetManager
              key={assetFocus?.id ?? 'inventory'}
              focus={assetFocus}
              onTicket={openTicket}
              onCreateTicket={startRequest}
            />
          )}
          {view === 'requests' && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">INCIDENT OPERATIONS & DIAGNOSTICS</p>
                  <h1>Investigate. Document. Verify.</h1>
                  <p className="muted">
                    A practical workspace for learning how to support people and systems.
                  </p>
                </div>
                <button className="button primary" onClick={() => startRequest()}>
                  <Plus size={18} />
                  New request
                </button>
              </div>
              <PracticeLibrary onCreated={created} />
              <section className="metrics" aria-label="Request totals">
                {navigation.map(({ key, label, Icon }) => (
                  <button
                    className={`metric ${key}`}
                    key={key}
                    onClick={() => {
                      setView('requests');
                      setFilter(key);
                    }}
                  >
                    <div>
                      <span>{label}</span>
                      <strong>{list.counts[key]}</strong>
                    </div>
                    <span className="metric-icon">
                      <Icon size={22} />
                    </span>
                  </button>
                ))}
              </section>
              {search && <p className="search-caption">Totals reflect your current search.</p>}
              {error && (
                <div className="error-box global-error" role="alert">
                  <span>{error}</span>
                  <button
                    onClick={() => {
                      setError('');
                      setRefreshKey((value) => value + 1);
                    }}
                  >
                    Retry
                  </button>
                </div>
              )}
              {notice && (
                <div className="notice" role="status">
                  <Check size={16} />
                  <span>{notice}</span>
                  <button
                    className="icon-button"
                    aria-label="Dismiss notification"
                    onClick={() => setNotice('')}
                  >
                    <X size={15} />
                  </button>
                </div>
              )}

              <div className="inbox-workspace">
                <section className="request-list" aria-label="Requests">
                  <div className="list-heading">
                    <div>
                      <h2>{filter === 'all' ? 'All requests' : statusLabels[filter]}</h2>
                      <span className="count-pill">{list.counts[filter]}</span>
                    </div>
                    <button
                      className="icon-button"
                      aria-label="Refresh requests"
                      onClick={() => {
                        setError('');
                        setRefreshKey((value) => value + 1);
                      }}
                    >
                      <RefreshCw size={17} className={loadingList ? 'spin' : ''} />
                    </button>
                  </div>
                  <div className="search-box">
                    <Search size={17} />
                    <input
                      type="search"
                      aria-label="Search requests"
                      placeholder="Search requests…"
                      value={search}
                      maxLength={200}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <div className="ticket-rows" aria-busy={loadingList}>
                    {!list.tickets.length ? (
                      <div className="empty-state">
                        {loadingList ? (
                          <LoaderCircle className="spin" size={26} />
                        ) : (
                          <Archive size={30} />
                        )}
                        <h3>{loadingList ? 'Loading requests…' : 'No requests here'}</h3>
                        <p>
                          {loadingList
                            ? 'Getting your workspace ready.'
                            : search
                              ? 'Try another search or clear the filters.'
                              : 'Create a request or choose another status.'}
                        </p>
                        {!loadingList && search && (
                          <button className="button secondary small" onClick={() => setSearch('')}>
                            Clear search
                          </button>
                        )}
                      </div>
                    ) : (
                      list.tickets.map((ticket) => (
                        <button
                          key={ticket.id}
                          className={`ticket-row ${selectedId === ticket.id ? 'selected' : ''}`}
                          onClick={() => setSelectedId(ticket.id)}
                          aria-pressed={selectedId === ticket.id}
                        >
                          <div className="row-top">
                            <span className="reference">{ticketReference(ticket.number)}</span>
                            <span className={`priority-label ${ticket.priority}`}>
                              {ticket.priority === 'high'
                                ? 'High priority'
                                : ticket.priority === 'low'
                                  ? 'Low priority'
                                  : 'Normal'}
                            </span>
                          </div>
                          <h3>{ticket.subject}</h3>
                          <p>{ticket.description}</p>
                          <div className="row-person">
                            <span>{ticket.customerName}</span>
                            <time dateTime={ticket.createdAt}>{formatDate(ticket.createdAt)}</time>
                          </div>
                          <StatusBadge status={ticket.status} />
                        </button>
                      ))
                    )}
                  </div>
                  <div className="list-footer">
                    Showing {list.tickets.length} of {list.counts[filter]} requests
                    {list.counts[filter] > 200 ? ' · first 200 results' : ''}
                  </div>
                </section>
                {selected ? (
                  <div className="detail-container" aria-busy={loadingDetail}>
                    <TicketPanel
                      key={selected.ticket.id}
                      detail={selected}
                      busy={busy || loadingDetail}
                      onUpdate={update}
                      onNote={addNote}
                      onOpenAsset={openAsset}
                      onEvidenceSaved={(value) => {
                        if (selectedRef.current === value.ticket.id) setDetail(value);
                      }}
                      onRefresh={() => setRefreshKey((value) => value + 1)}
                    />
                  </div>
                ) : (
                  <div className="empty-detail">
                    <MessageSquareText size={38} />
                    <h2>{loadingDetail ? 'Opening request…' : 'Room for a conversation'}</h2>
                    <p>
                      {loadingDetail
                        ? 'Loading the details and activity.'
                        : 'Choose a request to see its details, update its status, and add a note.'}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
          <footer className="page-footer">
            <span>
              SupportDesk <span className="separator">/</span> Built one useful step at a time.
            </span>
            <span>Local demo · v0.3</span>
          </footer>
        </div>
      </main>
      {showForm && (
        <NewTicketDialog
          asset={newRequestAsset}
          onClose={() => setShowForm(false)}
          onCreated={created}
        />
      )}
    </div>
  );
}
