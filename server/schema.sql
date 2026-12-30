-- Explicit SQL makes the data model visible while you learn it.
CREATE TABLE IF NOT EXISTS tickets (
  id UUID PRIMARY KEY,
  number INTEGER GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,
  customer_name TEXT NOT NULL CHECK (length(customer_name) BETWEEN 2 AND 80),
  customer_email TEXT NOT NULL CHECK (length(customer_email) <= 254),
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 3 AND 140),
  description TEXT NOT NULL CHECK (length(description) BETWEEN 10 AND 4000),
  category TEXT NOT NULL CHECK (category IN ('general', 'billing', 'booking', 'returns', 'technical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS ticket_events (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('created', 'status', 'priority', 'note')),
  body TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS tickets_status_created_idx ON tickets (status, created_at DESC);
CREATE INDEX IF NOT EXISTS events_ticket_idx ON ticket_events (ticket_id, id);

-- Additive migration: existing milestone-1 requests remain intact.
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS investigation JSONB;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS diagnostic_report JSONB;

-- Version 0.3: inventory and structured timing, preserving previous records.
CREATE TABLE IF NOT EXISTS assets (
  id UUID PRIMARY KEY,
  asset_tag TEXT NOT NULL UNIQUE CHECK (length(asset_tag) BETWEEN 2 AND 30),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 100),
  type TEXT NOT NULL CHECK (type IN ('laptop','desktop','monitor','printer','network','other')),
  model TEXT NOT NULL DEFAULT '', serial_number TEXT NOT NULL DEFAULT '',
  assigned_to TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('in_stock','in_use','maintenance','retired')),
  condition TEXT NOT NULL CHECK (condition IN ('good','fair','needs_repair','unknown')),
  purchased_on DATE, warranty_expires_on DATE, notes TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (status <> 'in_use' OR length(trim(assigned_to)) >= 2),
  CHECK (purchased_on IS NULL OR warranty_expires_on IS NULL OR warranty_expires_on >= purchased_on)
);
CREATE TABLE IF NOT EXISTS asset_events (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset_id UUID NOT NULL REFERENCES assets(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS asset_id UUID REFERENCES assets(id);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE ticket_events ADD COLUMN IF NOT EXISTS new_status TEXT
  CHECK (new_status IN ('open','in_progress','resolved'));
CREATE INDEX IF NOT EXISTS tickets_asset_idx ON tickets(asset_id);
CREATE INDEX IF NOT EXISTS assets_status_idx ON assets(status);
CREATE INDEX IF NOT EXISTS asset_events_asset_idx ON asset_events(asset_id,id);
CREATE INDEX IF NOT EXISTS ticket_events_status_date_idx ON ticket_events(new_status,created_at);

-- Recognise only the exact status messages produced by previous versions.
UPDATE ticket_events SET new_status = CASE
  WHEN body IN ('Status changed from Open to Resolved.', 'Status changed from In progress to Resolved.') THEN 'resolved'
  WHEN body IN ('Status changed from Resolved to Open.', 'Status changed from In progress to Open.') THEN 'open'
  WHEN body IN ('Status changed from Open to In progress.', 'Status changed from Resolved to In progress.') THEN 'in_progress'
END WHERE kind = 'status' AND new_status IS NULL;
-- A note's updated_at must never be used as a resolution timestamp.
UPDATE tickets t SET resolved_at = (
  SELECT max(e.created_at) FROM ticket_events e WHERE e.ticket_id=t.id AND e.new_status='resolved'
) WHERE t.status='resolved' AND t.resolved_at IS NULL;
