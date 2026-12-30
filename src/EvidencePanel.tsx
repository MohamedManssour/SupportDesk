import { useEffect, useState, type FormEvent } from 'react';
import { emptyInvestigation, type Investigation, type TicketDetail } from '../shared/tickets';
import { api, ApiError, errorMessage } from './api';

const fields = [
  ['symptom', 'Symptom', 'What does the user see? Include the exact error.'],
  ['impact', 'Impact and scope', 'Who is affected? What work is blocked? Why this priority?'],
  ['stepsTried', 'Investigation steps', 'Record each check and what it showed.'],
  ['findings', 'Findings', 'What does the evidence support? What is still unknown?'],
  ['resolution', 'Action taken', 'What did you change, or who did you escalate to?'],
  [
    'verification',
    'Retest evidence',
    'Repeat the original task. Record expected and actual results.',
  ],
  ['userUpdate', 'User update', 'Explain the outcome and next step in plain language.'],
] as const;

export function EvidencePanel({
  detail,
  busy,
  onSaved,
  onRefresh,
}: {
  detail: TicketDetail;
  busy: boolean;
  onSaved: (value: TicketDetail) => void;
  onRefresh: () => void;
}) {
  const [draft, setDraft] = useState<Investigation>(detail.investigation ?? emptyInvestigation);
  const [baseVersion, setBaseVersion] = useState(detail.ticket.version);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reportText, setReportText] = useState('');
  const [fileName, setFileName] = useState('');
  const disabled = busy || saving;
  const changedElsewhere = dirty && baseVersion !== detail.ticket.version;

  useEffect(() => {
    if (!dirty) {
      setDraft(detail.investigation ?? emptyInvestigation);
      setBaseVersion(detail.ticket.version);
    }
  }, [detail.investigation, detail.ticket.version, dirty]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function saveWorksheet(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await api.investigation(detail.ticket.id, {
        version: baseVersion,
        investigation: draft,
      });
      setDirty(false);
      onSaved(updated);
      setNotice('Investigation saved.');
    } catch (error) {
      setError(errorMessage(error));
      if (error instanceof ApiError && error.status === 409) onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function attachReport() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      let report: unknown;
      try {
        report = JSON.parse(reportText);
      } catch {
        throw new Error('The selected file is not valid JSON.');
      }
      const updated = await api.diagnostics(detail.ticket.id, detail.ticket.version, report);
      onSaved(updated);
      setReportText('');
      setFileName('');
      setNotice('Diagnostic report attached.');
    } catch (error) {
      setError(
        error instanceof ApiError
          ? errorMessage(error)
          : error instanceof Error
            ? error.message
            : 'Could not attach this report.',
      );
      if (error instanceof ApiError && error.status === 409) onRefresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="evidence-panel" aria-label="Support evidence">
      <div className="evidence-title">
        <h3>Support evidence</h3>
        <span className="count-pill">Lab workspace</span>
      </div>
      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <details open>
        <summary>
          Investigation worksheet{' '}
          <span>{dirty ? 'Unsaved draft' : draft.verificationStatus.replace('_', ' ')}</span>
        </summary>
        <p className="muted evidence-help">
          Capture your reasoning and retest. Save before switching requests; ticket status and
          verification are separate.
        </p>
        {changedElsewhere && (
          <div className="conflict-box" role="alert">
            <p>
              This request changed after you started editing. Your draft is preserved below. Copy
              any work you need before loading the saved worksheet.
            </p>
            <details>
              <summary>Review saved worksheet</summary>
              <pre>{JSON.stringify(detail.investigation ?? emptyInvestigation, null, 2)}</pre>
            </details>
            <button
              className="button secondary small"
              type="button"
              onClick={() => {
                setDraft(detail.investigation ?? emptyInvestigation);
                setBaseVersion(detail.ticket.version);
                setDirty(false);
                setError('');
              }}
            >
              Load saved worksheet
            </button>
          </div>
        )}
        <form onSubmit={saveWorksheet} className="worksheet-form">
          {fields.map(([key, label, placeholder]) => (
            <div className="worksheet-field" key={key}>
              <label htmlFor={`investigation-${key}`}>{label}</label>
              <textarea
                id={`investigation-${key}`}
                rows={2}
                maxLength={2000}
                value={draft[key]}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(event) => {
                  setDraft({ ...draft, [key]: event.target.value });
                  setDirty(true);
                  setNotice('');
                }}
              />
            </div>
          ))}
          <label>
            Verification result
            <select
              disabled={disabled}
              value={draft.verificationStatus}
              onChange={(event) => {
                setDraft({
                  ...draft,
                  verificationStatus: event.target.value as Investigation['verificationStatus'],
                });
                setDirty(true);
              }}
            >
              <option value="not_tested">Not tested</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed / unresolved</option>
            </select>
          </label>
          <button
            className="button primary small"
            disabled={disabled || !dirty || changedElsewhere}
          >
            Save investigation
          </button>
        </form>
      </details>
      <details>
        <summary>
          Diagnostic report{' '}
          <span>
            {detail.diagnosticReport
              ? `${detail.diagnosticReport.checks.length} checks`
              : 'No report'}
          </span>
        </summary>
        <p className="muted evidence-help">
          Run the included PowerShell collector, review its output, then attach the JSON. Attaching
          replaces the current report. Maximum file size: 24 KiB.
        </p>
        <label className="file-picker">
          Choose diagnostic JSON
          <input
            type="file"
            accept=".json,application/json"
            disabled={disabled || dirty}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              setError('');
              setNotice('');
              setReportText('');
              setFileName('');
              if (!file) return;
              if (file.size > 24 * 1024) {
                setError('Choose a JSON report smaller than 24 KiB.');
                return;
              }
              try {
                setReportText(await file.text());
                setFileName(file.name);
              } catch {
                setError('The selected file could not be read.');
              }
            }}
          />
        </label>
        {dirty && <p className="muted">Save your worksheet before attaching a report.</p>}
        {fileName && <p className="muted">Selected: {fileName}</p>}
        <button
          type="button"
          className="button secondary small"
          disabled={disabled || !reportText || dirty}
          onClick={() => void attachReport()}
        >
          Attach diagnostic report
        </button>
        {detail.diagnosticReport && (
          <div className="diagnostic-results">
            <p
              className={`report-origin ${detail.diagnosticReport.source === 'demo-fixture' ? 'fixture' : ''}`}
            >
              {detail.diagnosticReport.source === 'demo-fixture'
                ? 'SIMULATED SAMPLE — not collected from a device'
                : 'Collector marked this as a live run — verify the source'}
            </p>
            <p className="muted">
              {detail.diagnosticReport.deviceAlias} ·{' '}
              {new Date(detail.diagnosticReport.collectedAt).toLocaleString()}
            </p>
            {detail.diagnosticReport.checks.map((check) => (
              <article className="diagnostic-check" key={check.id}>
                <div>
                  <strong>{check.label}</strong>
                  <span className={`check-status ${check.status}`}>{check.status}</span>
                </div>
                <p>{check.summary}</p>
                {check.details && <pre>{check.details}</pre>}
              </article>
            ))}
          </div>
        )}
      </details>
    </section>
  );
}
