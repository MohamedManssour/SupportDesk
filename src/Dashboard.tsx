import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Clock3,
  Inbox,
  AlertTriangle,
  Monitor,
  RefreshCw,
  Plus,
  Check,
  Activity,
} from 'lucide-react';
import type { DashboardData } from '../shared/dashboard';
import { assetStatusLabels } from '../shared/assets';
import { ticketReference } from '../shared/tickets';
import { api, errorMessage } from './api';

export function duration(hours: number | null) {
  if (hours === null) return '—';
  if (hours < 1 / 60) return '<1m';
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}
const shortDate = (date: string) =>
  new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(date + 'T00:00:00Z'),
  );

function Trend({ data }: { data: DashboardData }) {
  const max = Math.max(
    2,
    Math.ceil(Math.max(0, ...data.trend.flatMap((day) => [day.created, day.resolved])) / 2) * 2,
  );
  const x = (index: number) => 40 + (index * 580) / Math.max(1, data.trend.length - 1);
  const y = (value: number) => 175 - (value / max) * 140;
  const points = (key: 'created' | 'resolved') =>
    data.trend.map((day, i) => `${x(i)},${y(day[key])}`).join(' ');
  return (
    <>
      <div className="chart-legend">
        <span>
          <i className="legend-dot intake" />
          Created <strong>{data.trend.reduce((n, day) => n + day.created, 0)}</strong>
        </span>
        <span>
          <i className="legend-dot closed" />
          Resolutions <strong>{data.trend.reduce((n, day) => n + day.resolved, 0)}</strong>
        </span>
      </div>
      <svg
        className="trend-chart"
        viewBox="0 0 650 215"
        role="img"
        aria-label={`Daily created requests and resolution events over ${data.days} days. Exact values are in the table below.`}
      >
        <title>Request activity, grouped by UTC day</title>
        {[0, 0.5, 1].map((ratio) => (
          <g key={ratio}>
            <line
              x1="40"
              x2="620"
              y1={y(max * ratio)}
              y2={y(max * ratio)}
              stroke="#e5ebe7"
              strokeDasharray="4 5"
            />
            <text x="27" y={y(max * ratio) + 4} textAnchor="end">
              {Number((max * ratio).toFixed(1))}
            </text>
          </g>
        ))}
        <polygon points={`40,175 ${points('created')} 620,175`} fill="#e1eee7" opacity="0.65" />
        <polyline
          points={points('created')}
          stroke="#24745d"
          strokeWidth="3"
          fill="none"
          strokeLinejoin="round"
        />
        <polyline
          points={points('resolved')}
          stroke="#ae792b"
          strokeWidth="2.5"
          strokeDasharray="6 4"
          fill="none"
          strokeLinejoin="round"
        />
        {[0, Math.floor((data.trend.length - 1) / 2), data.trend.length - 1].map((i) => (
          <text
            key={i}
            x={x(i)}
            y="202"
            textAnchor={i === 0 ? 'start' : i === data.trend.length - 1 ? 'end' : 'middle'}
          >
            {shortDate(data.trend[i].date)}
          </text>
        ))}
      </svg>
      <p className="chart-note">
        UTC dates. Resolving a reopened request adds another resolution event.
      </p>
      <details className="chart-data">
        <summary>View daily figures</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date (UTC)</th>
                <th>Created</th>
                <th>Resolutions</th>
              </tr>
            </thead>
            <tbody>
              {data.trend.map((day) => (
                <tr key={day.date}>
                  <td>{day.date}</td>
                  <td>{day.created}</td>
                  <td>{day.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

export function Dashboard({
  onRequests,
  onTicket,
  onAssets,
  onAsset,
  onCreate,
}: {
  onRequests: () => void;
  onTicket: (id: string, number: number) => void;
  onAssets: () => void;
  onAsset: (id: string, tag: string) => void;
  onCreate: () => void;
}) {
  const [days, setDays] = useState(30);
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .dashboard(days, controller.signal)
      .then((result) => {
        setData(result);
        setError('');
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [days, tick]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) setTick((n) => n + 1);
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);
  const counts = data?.assets;
  const assetTotal = counts?.total ?? 0;
  let stop = 0;
  const colors = ['#d0dcd4', '#24644f', '#d4a25c', '#99a7ad'];
  const stops = counts?.byStatus
    .map((item, index) => {
      const start = stop;
      stop += assetTotal ? (item.count / assetTotal) * 100 : 0;
      return `${colors[index]} ${start}% ${stop}%`;
    })
    .join(',');
  return (
    <div className="dashboard" aria-busy={loading}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SUPPORT OPERATIONS</p>
          <h1>Your workspace, at a glance.</h1>
          <p className="muted">Requests, equipment and the work that needs your attention.</p>
        </div>
        <button className="button primary" onClick={onCreate}>
          <Plus size={17} />
          New request
        </button>
      </div>
      <div className="dashboard-toolbar">
        <span className="live-caption">
          <span className="live-dot" />
          {data
            ? `Updated ${new Date(data.asOf).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : 'Loading workspace'}{' '}
          · refreshes every 30s
        </span>
        <div>
          <label htmlFor="dashboard-window">Activity window</label>
          <select
            id="dashboard-window"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button
            className="icon-button"
            aria-label="Refresh dashboard"
            onClick={() => setTick((n) => n + 1)}
          >
            <RefreshCw size={17} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>
      {error && (
        <div className="error-box" role="alert">
          {error} {data && 'Figures below are from the last successful update.'}
          <button className="button secondary small" onClick={() => setTick((n) => n + 1)}>
            Retry dashboard
          </button>
        </div>
      )}
      {!data ? (
        <div className="dashboard-empty">
          {loading
            ? 'Preparing your overview…'
            : 'The dashboard is unavailable. Retry when the server is running.'}
        </div>
      ) : (
        <>
          <section className="overview-cards" aria-label="Workspace metrics">
            <button className="overview-card" onClick={onRequests}>
              <div>
                <span>Unresolved requests</span>
                <Inbox size={19} />
              </div>
              <strong>{data.tickets.active}</strong>
              <p>
                {data.tickets.open} open · {data.tickets.inProgress} in progress
              </p>
              <ArrowUpRight className="metric-arrow" size={17} />
            </button>
            <button className="overview-card warning-card" onClick={onRequests}>
              <div>
                <span>High priority</span>
                <AlertTriangle size={19} />
              </div>
              <strong>{data.tickets.highPriority}</strong>
              <p>Unresolved · {data.tickets.aged} requests aged 3+ days</p>
              <ArrowUpRight className="metric-arrow" size={17} />
            </button>
            <article className="overview-card">
              <div>
                <span>Average time to resolve</span>
                <Clock3 size={19} />
              </div>
              <strong>{duration(data.tickets.averageResolutionHours)}</strong>
              <p>
                {data.tickets.resolutionSample} currently resolved requests · last {data.days} days
              </p>
            </article>
            <button className="overview-card" onClick={onAssets}>
              <div>
                <span>Equipment in use</span>
                <Monitor size={19} />
              </div>
              <strong>
                {data.assets.inUse}
                <small> / {data.assets.total}</small>
              </strong>
              <p>
                {data.assets.inStock} in stock · {data.assets.maintenance} in maintenance
              </p>
              <ArrowUpRight className="metric-arrow" size={17} />
            </button>
          </section>
          <div className="dashboard-grid">
            <section className="dashboard-panel activity-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">REQUEST FLOW</p>
                  <h2>Intake & resolutions</h2>
                </div>
                <span className="count-pill">{data.days} days</span>
              </div>
              <Trend data={data} />
            </section>
            <section className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">EQUIPMENT</p>
                  <h2>Inventory overview</h2>
                </div>
                <button className="text-button" onClick={onAssets}>
                  View assets <ArrowUpRight size={14} />
                </button>
              </div>
              <div className="inventory-overview">
                <div
                  className="asset-donut"
                  style={{ background: assetTotal ? `conic-gradient(${stops})` : '#e7ece9' }}
                  role="img"
                  aria-label={`Asset inventory: ${data.assets.byStatus.map((item) => `${item.count} ${assetStatusLabels[item.status]}`).join(', ')}`}
                >
                  <div>
                    <strong>{assetTotal}</strong>
                    <span>assets tracked</span>
                  </div>
                </div>
                <ul className="inventory-legend">
                  {data.assets.byStatus.map((item, i) => (
                    <li key={item.status}>
                      <i style={{ background: colors[i] }} />
                      <span>{assetStatusLabels[item.status]}</span>
                      <strong>{item.count}</strong>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="chart-note">
                Counts include retired equipment. Assignments are recorded manually.
              </p>
            </section>
            <section className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">CURRENT WORKLOAD</p>
                  <h2>Priority & queue age</h2>
                </div>
                <span className="count-pill">{data.tickets.active} active</span>
              </div>
              <div className="priority-bars">
                {data.priorities.map((item) => (
                  <div key={item.priority}>
                    <span className={`priority-label ${item.priority}`}>{item.priority}</span>
                    <div>
                      <i
                        style={{
                          width: `${data.tickets.active ? (item.count / data.tickets.active) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
              <div className="age-grid">
                {data.aging.map((bucket) => (
                  <div key={bucket.label}>
                    <strong>{bucket.count}</strong>
                    <span>{bucket.label}</span>
                  </div>
                ))}
              </div>
              <p className="chart-note">
                Age is time since creation for unresolved requests, not an SLA breach.
              </p>
            </section>
            <section className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">INVESTIGATION QUALITY</p>
                  <h2>Evidence & verification</h2>
                </div>
                <Activity size={20} />
              </div>
              <div className="evidence-summary">
                <strong>
                  {data.evidence.verified}
                  <small> / {data.tickets.total}</small>
                </strong>
                <span>requests marked as verified</span>
                <div className="evidence-progress">
                  <i
                    style={{
                      width: `${data.tickets.total ? (data.evidence.verified / data.tickets.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div className="evidence-counts">
                <p>
                  <span>
                    <Check size={15} />
                    Worksheets saved
                  </span>
                  <strong>{data.evidence.worksheets}</strong>
                </p>
                <p>
                  <span>Not tested / no worksheet</span>
                  <strong>{data.evidence.notTested}</strong>
                </p>
                <p>
                  <span>Failed verification</span>
                  <strong>{data.evidence.failed}</strong>
                </p>
                <p>
                  <span>Reports marked live / simulated</span>
                  <strong>
                    {data.evidence.liveReports} / {data.evidence.simulatedReports}
                  </strong>
                </p>
                <p>
                  <span>Reports with warnings or errors</span>
                  <strong>{data.evidence.reportsWithWarnings}</strong>
                </p>
                <p>
                  <span>Reports with unavailable checks</span>
                  <strong>{data.evidence.reportsWithUnavailable}</strong>
                </p>
              </div>
              <p className="chart-note">
                Verification is recorded by the technician. Report source labels are not
                independently verified.
              </p>
            </section>
            <section className="dashboard-panel queue-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">NEXT IN QUEUE</p>
                  <h2>Requests to review</h2>
                </div>
                <button className="text-button" onClick={onRequests}>
                  All requests <ArrowUpRight size={14} />
                </button>
              </div>
              {data.attention.length ? (
                <div className="queue-list">
                  {data.attention.map((ticket) => (
                    <button key={ticket.id} onClick={() => onTicket(ticket.id, ticket.number)}>
                      <span className="queue-reference">{ticketReference(ticket.number)}</span>
                      <span className="queue-title">
                        <strong>{ticket.subject}</strong>
                        <small>
                          {ticket.assetTag ?? 'No asset linked'} · {duration(ticket.ageHours)} old
                        </small>
                      </span>
                      <span className={`priority-label ${ticket.priority}`}>{ticket.priority}</span>
                      <ArrowUpRight size={15} />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="panel-empty">No unresolved requests. Your queue is clear.</div>
              )}
              <p className="chart-note">
                Up to five requests, ordered by priority and then oldest first.
              </p>
            </section>
            <section className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">ASSET PLANNING</p>
                  <h2>Warranty attention</h2>
                </div>
                <Monitor size={20} />
              </div>
              <div className="warranty-totals">
                <div>
                  <strong>{data.assets.warrantyDue}</strong>
                  <span>Expires within 30 days</span>
                </div>
                <div>
                  <strong>{data.assets.warrantyExpired}</strong>
                  <span>Already expired</span>
                </div>
              </div>
              {data.warranty.length ? (
                <ul className="warranty-list">
                  {data.warranty.map((asset) => (
                    <li key={asset.id}>
                      <button onClick={() => onAsset(asset.id, asset.assetTag)}>
                        <span>
                          <strong>{asset.assetTag}</strong>
                          <small>{asset.name}</small>
                        </span>
                        <span>
                          {shortDate(asset.warrantyExpiresOn)}
                          <ArrowUpRight size={14} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="panel-empty">No recorded warranties need attention.</p>
              )}
              <p className="chart-note">
                Retired assets excluded. {data.assets.warrantyUnknown} assets have no warranty date.
                Showing the five earliest dates.
              </p>
            </section>
          </div>
          <details className="metric-definitions">
            <summary>How these figures are calculated</summary>
            <p>
              Snapshot cards use all saved requests and assets, independent of inbox search. The
              activity window applies to the trend and average resolution time. Time to resolve is
              creation to the latest resolution for requests currently resolved within that window;
              reopened requests are excluded until resolved again. Notes and report imports do not
              reset that timer.{' '}
              {data.tickets.resolvedWithoutTimestamp > 0 &&
                `${data.tickets.resolvedWithoutTimestamp} older resolved requests have no recorded resolution timestamp and are excluded from the average.`}{' '}
              Diagnostic counts use the latest report on each request, including labelled
              simulations. This is your local practice workspace, not a measure of real customer
              outcomes.
            </p>
          </details>
        </>
      )}
    </div>
  );
}
