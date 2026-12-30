import type { AssetSummary } from '../shared/assets';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import {
  categories,
  categoryLabels,
  type TicketCategory,
  type TicketDetail,
} from '../shared/tickets';
import { api, errorMessage } from './api';

export function NewTicketDialog({
  asset,
  onClose,
  onCreated,
}: {
  asset?: AssetSummary | null;
  onClose: () => void;
  onCreated: (detail: TicketDetail) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      const result = await api.create({
        assetId: asset?.id ?? null,
        customerName: String(form.get('customerName')),
        customerEmail: String(form.get('customerEmail')),
        subject: String(form.get('subject')),
        description: String(form.get('description')),
        category: String(form.get('category')) as TicketCategory,
      });
      onCreated(result);
    } catch (error) {
      setError(errorMessage(error));
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="request-dialog"
      aria-labelledby="new-request-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <div className="dialog-heading">
        <div>
          <p className="eyebrow">CUSTOMER INTAKE</p>
          <h2 id="new-request-title">Start a new request</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Close new request"
          onClick={onClose}
          disabled={saving}
        >
          <X size={20} />
        </button>
      </div>
      <p className="muted">
        Add the details your team needs to help. Use fictional information in this demo.
      </p>
      {asset && (
        <p className="linked-asset-banner">
          Linked equipment: <strong>{asset.assetTag}</strong> · {asset.name}
        </p>
      )}
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>
            Your name
            <input
              name="customerName"
              required
              minLength={2}
              maxLength={80}
              autoFocus
              placeholder="Alex Morgan"
              autoComplete="name"
            />
          </label>
          <label>
            Email address
            <input
              name="customerEmail"
              type="email"
              required
              maxLength={254}
              placeholder="alex@example.com"
              autoComplete="email"
            />
          </label>
        </div>
        <label>
          Subject
          <input
            name="subject"
            required
            minLength={3}
            maxLength={140}
            placeholder="How can we help?"
          />
        </label>
        <label>
          Category
          <select name="category" aria-label="Category" defaultValue="general">
            {categories.map((category) => (
              <option key={category} value={category}>
                {categoryLabels[category]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Message
          <textarea
            name="description"
            required
            minLength={10}
            maxLength={4000}
            rows={5}
            placeholder="Tell us a little more about your request…"
          />
        </label>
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
            {saving && <LoaderCircle className="spin" size={16} />}
            {saving ? 'Submitting…' : 'Submit request'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
