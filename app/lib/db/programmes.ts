/**
 * Repository functions for programmes and their eligibility + cycle rows.
 *
 * Writes are idempotent per programme slug: re-ingesting the same digest updates
 * the programme in place and replaces its single current requirement row and its
 * current digest-sourced cycle observation, rather than piling up duplicates.
 */

import { getDb } from "./index";
import type {
  ProgrammeRow,
  EligibilityRequirementRow,
  CycleObservationRow,
} from "./types";

export interface ProgrammeInput {
  slug: string;
  employer: string;
  programme_name: string;
  programme_type: string | null;
  sector: string | null;
  summary: string | null;
  official_url: string | null;
  source_url: string | null;
  is_genuine_programme: 0 | 1 | null;
  genuine_confidence: "high" | "medium" | "low" | null;
  date_discovered: string | null;
  date_last_verified: string | null;
}

export interface RequirementInput {
  required_degree: string | null;
  acceptable_disciplines: string | null;
  min_grade: string | null;
  graduation_year_rule: string | null;
  nysc_rule: string | null;
  age_limit: string | null;
  experience_required: string | null;
  citizenship_residency: string | null;
  location_relocation: string | null;
  other_conditions: string | null;
  confidence: "confirmed" | "unverified";
  source_url: string | null;
}

export interface CycleInput {
  recruitment_period: string | null;
  opening_date: string | null;
  closing_date: string | null;
  status: "open" | "closed" | "upcoming" | "unknown" | null;
  observed_in_year: number | null;
  source: string | null;
}

/** Insert a programme, or update it in place if the slug already exists. Returns its id. */
export function upsertProgramme(input: ProgrammeInput): number {
  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO programme
         (slug, employer, programme_name, programme_type, sector, summary,
          official_url, source_url, is_genuine_programme, genuine_confidence,
          date_discovered, date_last_verified, updated_at)
       VALUES
         (@slug, @employer, @programme_name, @programme_type, @sector, @summary,
          @official_url, @source_url, @is_genuine_programme, @genuine_confidence,
          @date_discovered, @date_last_verified, datetime('now'))
       ON CONFLICT(slug) DO UPDATE SET
          employer = excluded.employer,
          programme_name = excluded.programme_name,
          programme_type = excluded.programme_type,
          sector = excluded.sector,
          summary = excluded.summary,
          official_url = excluded.official_url,
          source_url = excluded.source_url,
          is_genuine_programme = excluded.is_genuine_programme,
          genuine_confidence = excluded.genuine_confidence,
          -- keep the earliest date_discovered
          date_discovered = COALESCE(programme.date_discovered, excluded.date_discovered),
          date_last_verified = excluded.date_last_verified,
          updated_at = datetime('now')
       RETURNING id`,
    )
    .get(input) as { id: number };
  return row.id;
}

/** Replace the programme's eligibility requirement with a single fresh row. */
export function replaceRequirement(
  programmeId: number,
  input: RequirementInput,
): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(
      "DELETE FROM eligibility_requirement WHERE programme_id = ?",
    ).run(programmeId);
    db.prepare(
      `INSERT INTO eligibility_requirement
         (programme_id, required_degree, acceptable_disciplines, min_grade,
          graduation_year_rule, nysc_rule, age_limit, experience_required,
          citizenship_residency, location_relocation, other_conditions,
          confidence, source_url)
       VALUES
         (@programme_id, @required_degree, @acceptable_disciplines, @min_grade,
          @graduation_year_rule, @nysc_rule, @age_limit, @experience_required,
          @citizenship_residency, @location_relocation, @other_conditions,
          @confidence, @source_url)`,
    ).run({ programme_id: programmeId, ...input });
  });
  tx();
}

/** Replace the programme's current digest-sourced cycle observation with a fresh one. */
export function replaceDigestCycleObservation(
  programmeId: number,
  input: CycleInput,
): void {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(
      "DELETE FROM cycle_observation WHERE programme_id = ? AND source LIKE 'digest%'",
    ).run(programmeId);
    db.prepare(
      `INSERT INTO cycle_observation
         (programme_id, recruitment_period, opening_date, closing_date, status,
          observed_in_year, source)
       VALUES
         (@programme_id, @recruitment_period, @opening_date, @closing_date,
          @status, @observed_in_year, @source)`,
    ).run({ programme_id: programmeId, ...input });
  });
  tx();
}

export function listProgrammes(): ProgrammeRow[] {
  return getDb()
    .prepare("SELECT * FROM programme ORDER BY date_discovered DESC, id DESC")
    .all() as ProgrammeRow[];
}

export function getProgrammeBySlug(slug: string): ProgrammeRow | null {
  return (
    (getDb()
      .prepare("SELECT * FROM programme WHERE slug = ?")
      .get(slug) as ProgrammeRow | undefined) ?? null
  );
}

export function getRequirementForProgramme(
  programmeId: number,
): EligibilityRequirementRow | null {
  return (
    (getDb()
      .prepare(
        "SELECT * FROM eligibility_requirement WHERE programme_id = ? ORDER BY id DESC LIMIT 1",
      )
      .get(programmeId) as EligibilityRequirementRow | undefined) ?? null
  );
}

export function getCycleObservationsForProgramme(
  programmeId: number,
): CycleObservationRow[] {
  return getDb()
    .prepare(
      "SELECT * FROM cycle_observation WHERE programme_id = ? ORDER BY date_recorded DESC, id DESC",
    )
    .all(programmeId) as CycleObservationRow[];
}

export function countProgrammes(): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS n FROM programme")
    .get() as { n: number };
  return row.n;
}
