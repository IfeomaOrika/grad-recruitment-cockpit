/**
 * Grad Recruitment Cockpit - local SQLite schema, embedded as a string so it
 * survives bundling (no runtime .sql file read, no import.meta.dirname).
 * This is the single source of truth for the schema. Idempotent: safe to run
 * on every boot.
 */

export const SCHEMA_SQL = `-- Grad Recruitment Cockpit - local SQLite schema.
--
-- This is the structured store the markdown digests could not hold: programmes,
-- their eligibility requirements, your profile, your applications, and the
-- observed recruitment-cycle facts. Job descriptions, resumes, cover letters
-- and PDFs stay on disk as files, linked here by id.
--
-- Design rules that match the plan:
--   * Every date and requirement can be blank. We never invent one.
--   * Requirements carry a confidence: 'confirmed' (read off the official page)
--     or 'unverified' (inferred or not yet checked).
--   * This file is idempotent (IF NOT EXISTS) so it is safe to run on boot.

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- --------------------------------------------------------------------------
-- programme: one graduate opportunity (the thing you discover and assess).
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS programme (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  slug                 TEXT NOT NULL UNIQUE,
  employer             TEXT NOT NULL,
  programme_name       TEXT NOT NULL,
  programme_type       TEXT,            -- trainee | analyst | entry-level | development | scheme | other
  sector               TEXT,            -- banking | oil-and-gas | fmcg | telco | consulting | ...
  summary              TEXT,
  official_url         TEXT,
  source_url           TEXT,
  is_genuine_programme INTEGER,         -- 1 = real scheme, 0 = ordinary vacancy, NULL = unscored
  genuine_confidence   TEXT,            -- high | medium | low
  date_discovered      TEXT,            -- ISO date
  date_last_verified   TEXT,            -- ISO date
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_programme_sector ON programme(sector);
CREATE INDEX IF NOT EXISTS idx_programme_type   ON programme(programme_type);

-- --------------------------------------------------------------------------
-- eligibility_requirement: the requirements for one programme, each marked
-- confirmed or unverified. One programme has many requirements.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS eligibility_requirement (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  programme_id          INTEGER NOT NULL REFERENCES programme(id) ON DELETE CASCADE,
  required_degree       TEXT,           -- e.g. "Bachelor's", "LLB", "any"
  acceptable_disciplines TEXT,          -- e.g. "any" or "Law, Business, Economics"
  min_grade             TEXT,           -- e.g. "Second Class Upper"
  graduation_year_rule  TEXT,           -- e.g. "2023-2025"
  nysc_rule             TEXT,           -- completed | in-progress-accepted | not-required | unknown
  age_limit             TEXT,           -- e.g. "under 26"
  experience_required   TEXT,           -- e.g. "none", "6 months"
  citizenship_residency TEXT,           -- e.g. "Nigerian national"
  location_relocation   TEXT,           -- e.g. "Lagos onsite", "remote"
  other_conditions      TEXT,
  confidence            TEXT NOT NULL DEFAULT 'unverified', -- confirmed | unverified
  source_url            TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_req_programme ON eligibility_requirement(programme_id);

-- --------------------------------------------------------------------------
-- eligibility_profile: you, as a single row. The yardstick every programme is
-- measured against. Seeded from config/eligibility-profile.md.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS eligibility_profile (
  id                  INTEGER PRIMARY KEY CHECK (id = 1), -- single row
  full_name           TEXT,
  degree              TEXT,
  discipline          TEXT,
  institution         TEXT,
  graduation_year     INTEGER,
  class_of_degree     TEXT,
  nysc_status         TEXT,             -- completed | in-progress | not-started | exempt
  date_of_birth       TEXT,             -- ISO date, optional
  citizenship         TEXT,
  residency           TEXT,
  willing_to_relocate INTEGER,          -- 1 | 0 | NULL
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

-- --------------------------------------------------------------------------
-- application: your progress on one programme, through the ten stages.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS application (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  programme_id   INTEGER NOT NULL REFERENCES programme(id) ON DELETE CASCADE,
  stage          TEXT NOT NULL DEFAULT 'discovered',
  -- stages: discovered | eligibility-review | saved | in-progress | applied
  --         | assessment | interview | offer | rejected | withdrawn
  deadline       TEXT,                  -- ISO date, optional
  follow_up_date TEXT,                  -- ISO date, optional
  documents      TEXT,                  -- JSON array of file paths/links
  notes          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(programme_id)
);

CREATE INDEX IF NOT EXISTS idx_application_stage ON application(stage);

-- A dated log of stage changes, so an application's whole journey is visible.
CREATE TABLE IF NOT EXISTS application_history (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES application(id) ON DELETE CASCADE,
  from_stage     TEXT,
  to_stage       TEXT NOT NULL,
  note           TEXT,
  changed_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_history_application ON application_history(application_id);

-- --------------------------------------------------------------------------
-- cycle_observation: dated facts about when a programme recruits, so timing
-- can be predicted from history without ever inventing a date.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cycle_observation (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  programme_id      INTEGER NOT NULL REFERENCES programme(id) ON DELETE CASCADE,
  recruitment_period TEXT,             -- e.g. "Q1", "January-March", when known
  opening_date      TEXT,              -- ISO date, only when actually stated
  closing_date      TEXT,              -- ISO date, only when actually stated
  status            TEXT,              -- open | closed | upcoming | unknown
  observed_in_year  INTEGER,
  source            TEXT,
  date_recorded     TEXT NOT NULL DEFAULT (date('now'))
);

CREATE INDEX IF NOT EXISTS idx_cycle_programme ON cycle_observation(programme_id);
CREATE INDEX IF NOT EXISTS idx_cycle_status    ON cycle_observation(status);

-- --------------------------------------------------------------------------
-- meta: schema bookkeeping.
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

INSERT INTO meta(key, value) VALUES ('schema_version', '1')
  ON CONFLICT(key) DO NOTHING;
`;
