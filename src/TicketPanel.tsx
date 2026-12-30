import { AssetLink } from './AssetLink';
import { EvidencePanel } from './EvidencePanel';
import { useState, type FormEvent } from 'react';
import { CircleCheck, Clock3, MessageSquare, Mail, UserRound, LoaderCircle } from 'lucide-react';
import {
  categoryLabels,
  priorities,
  statuses,
  statusLabels,
  ticketReference,
  type TicketDetail,
  type TicketPriority,
  type TicketStatus,
  type TicketUpdate,
} from '../shared/tickets';

export function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span className={`status-badge ${status}`}>
      <span aria-hidden="true" />
      {statusLabels[status]}
    </span>
  );
}

export function TicketPanel({
  detail,
  busy,
  onUpdate,
  onNote,
  onOpenAsset,
  onEvidenceSaved,
  onRefresh,
}: {
  detail: TicketDetail;
  onOpenAsset: (id: string, tag: string) => void;
  onEvidenceSaved: (value: TicketDetail) => void;
  onRefresh: () => void;
  busy: boolean;
  onUpdate: (changes: Omit<TicketUpdate, 'version'>) => Promise<void>;
  onNote: (body: string) => Promise<boolean>;
}) {
  const { ticket, events } = detail;
  const [note, setNote] = useState('');
  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await onNote(note)) setNote('');
  }
  return (
    <section className="ticket-panel" aria-label="Request details">
      <div className="detail-heading">
        <div className="detail-meta">
          <span className="reference">{ticketReference(ticket.number)}</span>
          <StatusBadge status={ticket.status} />
        </div>
        <h2>{ticket.subject}</h2>
        <p className="muted">
          {categoryLabels[ticket.category]} <span className="separator">/</span> Created{' '}
          {formatDate(ticket.createdAt)}
        </p>
      </div>
      <div className="requester">
        <div className="avatar">
          {ticket.customerName
            .split(' ')
            .map((part) => part[0])
            .slice(0, 2)
            .join('')
            .toUpperCase()}
        </div>
        <div>
          <strong>{ticket.customerName}</strong>
          <span>
            <Mail size={13} />
            {ticket.customerEmail}
          </span>
        </div>
      </div>
      <div className="customer-message">
        <p>{ticket.description}</p>
      </div>
      <div className="ticket-controls">
        <label>
          Status
          <select
            aria-label="Status"
            value={ticket.status}
            disabled={busy}
            onChange={(event) => void onUpdate({ status: event.target.value as TicketStatus })}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select
            aria-label="Priority"
            value={ticket.priority}
            disabled={busy}
            onChange={(event) => void onUpdate({ priority: event.target.value as TicketPriority })}
          >
            {priorities.map((priority) => (
              <option key={priority} value={priority}>
                {priority[0].toUpperCase() + priority.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <AssetLink
        asset={detail.asset}
        busy={busy}
        onChange={(assetId) => onUpdate({ assetId })}
        onOpen={onOpenAsset}
      />
      <EvidencePanel detail={detail} busy={busy} onSaved={onEvidenceSaved} onRefresh={onRefresh} />
      <div className="activity-heading">
        <h3>Activity</h3>
        <span>
          {events.length} {events.length === 1 ? 'update' : 'updates'}
        </span>
      </div>
      <ol className="activity-list">
        {events.map((event) => (
          <li key={event.id}>
            <span className={`event-icon ${event.kind}`} aria-hidden="true">
              {event.kind === 'note' ? (
                <MessageSquare size={14} />
              ) : event.kind === 'created' ? (
                <UserRound size={14} />
              ) : event.kind === 'status' ? (
                <CircleCheck size={14} />
              ) : (
                <Clock3 size={14} />
              )}
            </span>
            <div>
              <div className="event-meta">
                <strong>{event.actor}</strong>
                <time dateTime={event.createdAt}>{formatDate(event.createdAt)}</time>
              </div>
              <p className={event.kind === 'note' ? 'note-body' : ''}>{event.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <form className="note-form" onSubmit={submitNote}>
        <label htmlFor="internal-note">Internal note</label>
        <textarea
          id="internal-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          minLength={3}
          maxLength={4000}
          required
          rows={3}
          placeholder="Leave context for your team…"
          disabled={busy}
        />
        <div className="note-footer">
          <span>Saved to this request. No email is sent.</span>
          <button className="button primary small" disabled={busy || note.trim().length < 3}>
            {busy && <LoaderCircle className="spin" size={15} />}Add note
          </button>
        </div>
      </form>
    </section>
  );
}
