-- Anonymous contribute staging (never the live research corpus).
-- The App also runs this automatically on startup (CREATE TABLE IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS site_submissions (
  id UUID PRIMARY KEY,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  name TEXT,
  country TEXT,
  continent TEXT,
  era TEXT,
  year_midpoint TEXT,
  civilization TEXT,
  religion TEXT,
  architecture_style TEXT,
  material TEXT,
  structure TEXT,
  area_m2 TEXT,
  preservation TEXT,
  popularity TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  source_url TEXT,
  photo_license TEXT,
  why_belongs TEXT,
  contact_email TEXT,
  target_site TEXT,
  field_name TEXT,
  proposed_value TEXT,
  ip_hash TEXT,
  photo_path TEXT,
  agent_report JSONB,
  public_summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_note TEXT
);

CREATE INDEX IF NOT EXISTS site_submissions_status_idx ON site_submissions (status, created_at DESC);
