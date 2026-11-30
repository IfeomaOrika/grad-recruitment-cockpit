// Parsed role from a daily digest.
export type ParsedRole = {
  slug: string;
  index: number;
  date_sourced: string;
  title: string;
  company: string;
  apply_url: string;
  // Fields parsed from the bullet list
  status_text: string | null;
  board: string | null;
  location: string | null;
  comp: string | null;
  posted: string | null;
  pitch: string | null;
  responsibilities: string[];
  must_have: string[];
  nice_to_have: string[];
  tech: string[];
  ai_leverage: string[];
  match_notes: string | null;
  // Computed flags from the comp / location / match_notes lines
  flags: string[];
  // Raw markdown of the section, for the JD
  raw_markdown: string;
  // --- Graduate-recruitment fields (Phase 1). All optional so older data-role
  // digests still parse. Single-value unless noted. ---
  sector?: string | null;
  programme_type?: string | null;
  genuine_raw?: string | null; // e.g. "Yes (high)"
  relocation?: string | null;
  required_degree?: string | null;
  acceptable_disciplines?: string | null;
  min_grade?: string | null;
  graduation_year_rule?: string | null;
  nysc_rule?: string | null;
  age_limit?: string | null;
  experience_required?: string | null;
  citizenship_residency?: string | null;
  recruitment_period?: string | null;
  opening_date_raw?: string | null;
  closing_date_raw?: string | null;
  cycle_status?: string | null;
  official_url?: string | null;
  date_last_verified?: string | null;
};

export type RoleStatus = {
  company: string;
  title: string;
  apply_url: string;
  date_sourced: string;
  favorite: boolean;
  applied: boolean;
  applied_at: string | null;
  outcome: Outcome | null;
  notes: string;
  resume_versions: string[];
  cover_letter_versions: string[];
};

export type Outcome =
  | "interview"
  | "offer"
  | "rejected"
  | "ghosted"
  | "withdrew";

export type StatusFile = {
  version: 1;
  roles: Record<string, RoleStatus>;
};

export type AdjacencyAnswer = { question: string; answer: string };
