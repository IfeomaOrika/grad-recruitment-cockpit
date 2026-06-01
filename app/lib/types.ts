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
