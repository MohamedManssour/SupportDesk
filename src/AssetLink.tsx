import { useEffect, useState } from 'react';
import type { AssetSummary } from '../shared/assets';
import { api, errorMessage } from './api';

export function AssetLink({
  asset,
  busy,
  onChange,
  onOpen,
}: {
  asset: AssetSummary | null;
  busy: boolean;
  onChange: (id: string | null) => Promise<void>;
  onOpen: (id: string, tag: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [choices, setChoices] = useState<AssetSummary[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .assets(search, '', 0, controller.signal, 20)
        .then((result) => {
          setChoices(result.assets);
          setError('');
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
  }, [search]);
  const options =
    asset && !choices.some((item) => item.id === asset.id) ? [asset, ...choices] : choices;
  return (
    <details className="asset-link">
      <summary>
        Linked equipment <span>{asset?.assetTag ?? 'No asset linked'}</span>
      </summary>
      {asset && (
        <button className="text-button" onClick={() => onOpen(asset.id, asset.assetTag)}>
          View {asset.name}
        </button>
      )}
      <label htmlFor="asset-link-search">Find equipment</label>
      <input
        id="asset-link-search"
        placeholder="Search asset tag, name or person"
        maxLength={200}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <label htmlFor="linked-asset">Linked asset</label>
      <select
        id="linked-asset"
        disabled={busy || loading}
        value={asset?.id ?? ''}
        onChange={(e) => void onChange(e.target.value || null)}
      >
        <option value="">No asset linked</option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.assetTag} · {item.name}
          </option>
        ))}
      </select>
      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}
      <p className="chart-note">
        Showing up to 20 matches. Search to narrow the list. An asset link does not verify that a
        diagnostic report came from that device.
      </p>
    </details>
  );
}
