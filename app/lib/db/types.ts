/**
 * Row shapes for the SQLite tables. These mirror schema.ts. Nullable columns are
 * typed `| null` because better-sqlite3 returns SQL NULL as JS null.
 */

export type GenuineConfidence = "high" | "medium" | "low";

export interface ProgrammeRow {
  id: number;
  slug: string;
  employer: string;
  programme_name: string;
  programme_type: string | null;
  sector: string | null;
  summary: string | null;
  official_url: string | null;
  source_url: string | null;
  is_genuine_programme: 0 | 1 | null;
  genuine_confidence: GenuineConfidence | null;
  date_discovered: string | null;
  date_last_verified: string | null;
  created_at: string;
  updated_at: string;
}

export type RequirementConfidence = "confirmed" | "unverified";

export interface EligibilityRequirementRow {
  id: number;
  programme_id: number;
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
  confidence: RequirementConfidence;
  source_url: string | null;
  created_at: string;
}

export type NyscStatus =
  | "completed"
  | "in-progress"
  | "not-started"
  | "exempt";

export interface EligibilityProfileRow {
  id: 1;
  full_name: string | null;
  degree: string | null;
  discipline: string | null;
  institution: string | null;
  graduation_year: number | null;
  class_of_degree: string | null;
  nysc_status: NyscStatus | null;
  date_of_birth: string | null;
  citizenship: string | null;
  residency: string | null;
  willing_to_relocate: 0 | 1 | null;
  updated_at: string;
}

export type ApplicationStage =
  | "discovered"
  | "eligibility-review"
  | "saved"
  | "in-progress"
  | "applied"
  | "assessment"
  | "interview"
  | "offer"
  | "rejected"
  | "withdrawn";

export interface ApplicationRow {
  id: number;
  programme_id: number;
  stage: ApplicationStage;
  deadline: string | null;
  follow_up_date: string | null;
  documents: string | null; // JSON array string
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type CycleStatus = "open" | "closed" | "upcoming" | "unknown";

export interface CycleObservationRow {
  id: number;
  programme_id: number;
  recruitment_period: string | null;
  opening_date: string | null;
  closing_date: string | null;
  status: CycleStatus | null;
  observed_in_year: number | null;
  source: string | null;
  date_recorded: string;
}
