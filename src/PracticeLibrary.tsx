import { useState } from 'react';
import { practiceCases, practiceTicket } from '../shared/practice';
import type { TicketDetail } from '../shared/tickets';
import { api, errorMessage } from './api';

export function PracticeLibrary({ onCreated }: { onCreated: (detail: TicketDetail) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create(index: number) {
    setBusy(true);
    setError('');
    try {
      onCreated(await api.create(practiceTicket(index)));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="practice-library">
      <summary>
        <span>Practice library</span>
        <span>6 guided support cases</span>
      </summary>
      <p className="muted">
        Reproduce an issue, gather evidence, explain the outcome. Each article includes a retest and
        an escalation point. Windows checks require your own Windows run.
      </p>
      {error && (
        <p role="alert" className="error-box">
          {error}
        </p>
      )}
      <div className="practice-grid">
        {practiceCases.map((item, index) => (
          <details key={item.id}>
            <summary>
              <span>
                {item.id} · {item.title}
              </span>
            </summary>
            <p className="eyebrow">{item.environment}</p>
            <p>{item.symptom}</p>
            <ol>
              {item.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p>
              <strong>When to escalate:</strong> {item.escalation}
            </p>
            <p>
              <strong>Example update after doing the checks:</strong> {item.userUpdate}
            </p>
            <button
              type="button"
              className="button secondary small"
              disabled={busy}
              onClick={() => void create(index)}
            >
              Create practice request
            </button>
          </details>
        ))}
      </div>
    </details>
  );
}
