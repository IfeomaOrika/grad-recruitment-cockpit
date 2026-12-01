/**
 * Ingest a parsed daily digest into the structured database.
 *
 * The researcher writes the markdown digest (the UI's source). This turns each
 * parsed programme into structured rows: a programme, its single eligibility
 * requirement, and a current cycle observation. Idempotent per slug, so running
 * it repeatedly on the same digest does not create duplicates.
 *
 * Nothing here invents data: "Not stated" and blanks become NULL, and only real
 * YYYY-MM-DD dates are stored as dates.
 */

import { z } from "zod";
import type { ParsedRole } from "./types";
import {
  upsertProgramme,
  replaceRequirement,
  replaceDigestCycleObservation,
} from "./db/programmes";

export interface IngestSummary {
  total: number;
  written: number;
  skipped: number;
  errors: string[];
}

const NOT_STATED = /^(not stated|not disclosed|none listed|n\/?a|tbd|unknown)\.?$/i;

/** Trim and treat "Not stated"-style placeholders (and blanks) as null. */
function clean(v: string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  if (t === "" || NOT_STATED.test(t)) return null;
  return t;
}

/** Only accept a real ISO calendar date; anything else (a period, prose) is null. */
function isoDate(v: string | null | undefined): string | null {
  const t = clean(v);
  if (!t) return null;
  const m = t.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  return m ? m[1] : null;
}

function parseGenuine(raw: string | null | undefined): {
  is_genuine_programme: 0 | 1 | null;
  genuine_confidence: "high" | "medium" | "low" | null;
} {
  const t = clean(raw)?.toLowerCase() ?? "";
  if (!t) return { is_genuine_programme: null, genuine_confidence: null };
  if (t.startsWith("no")) {
    return { is_genuine_programme: 0, genuine_confidence: null };
  }
  const conf = t.includes("high")
    ? "high"
    : t.includes("medium")
      ? "medium"
      : t.includes("low")
        ? "low"
        : null;
  return { is_genuine_programme: 1, genuine_confidence: conf };
}

const CYCLE_STATUSES = ["open", "closed", "upcoming", "unknown"] as const;
function parseCycleStatus(
  raw: string | null | undefined,
): "open" | "closed" | "upcoming" | "unknown" {
  const t = clean(raw)?.toLowerCase() ?? "";
  const hit = CYCLE_STATUSES.find((s) => t.includes(s));
  return hit ?? "unknown";
}

function yearOf(date: string): number | null {
  const m = date.match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}

// Runtime guard for the minimum a programme needs to be storable.
const programmeGuard = z.object({
  slug: z.string().min(1),
  employer: z.string().min(1),
  programme_name: z.string().min(1),
});

/**
 * Ingest parsed roles from one digest into the database.
 * `date` is the digest date (YYYY-MM-DD), used as the discovery/observation date.
 */
export function ingestParsedRoles(
  roles: ParsedRole[],
  date: string,
): IngestSummary {
  const summary: IngestSummary = {
    total: roles.length,
    written: 0,
    skipped: 0,
    errors: [],
  };

  for (const role of roles) {
    try {
      const base = {
        slug: role.slug,
        employer: role.company,
        programme_name: role.title,
      };
      const check = programmeGuard.safeParse(base);
      if (!check.success) {
        summary.skipped++;
        summary.errors.push(`skipped ${role.slug || "(no slug)"}: missing name/employer`);
        continue;
      }

      const genuine = parseGenuine(role.genuine_raw);
      const officialUrl = clean(role.official_url) ?? clean(role.apply_url);
      const lastVerified = isoDate(role.date_last_verified) ?? date;

      const programmeId = upsertProgramme({
        slug: role.slug,
        employer: role.company,
        programme_name: role.title,
        programme_type: clean(role.programme_type),
        sector: clean(role.sector),
        summary: clean(role.pitch),
        official_url: officialUrl,
        source_url: clean(role.board),
        is_genuine_programme: genuine.is_genuine_programme,
        genuine_confidence: genuine.genuine_confidence,
        date_discovered: date,
        date_last_verified: lastVerified,
      });

      // One requirement row per programme. Confidence is 'confirmed' when we have
      // an official page it was sourced from, else 'unverified'.
      replaceRequirement(programmeId, {
        required_degree: clean(role.required_degree),
        acceptable_disciplines: clean(role.acceptable_disciplines),
        min_grade: clean(role.min_grade),
        graduation_year_rule: clean(role.graduation_year_rule),
        nysc_rule: clean(role.nysc_rule),
        age_limit: clean(role.age_limit),
        experience_required: clean(role.experience_required),
        citizenship_residency: clean(role.citizenship_residency),
        location_relocation: clean(role.relocation) ?? clean(role.location),
        other_conditions: null,
        confidence: officialUrl ? "confirmed" : "unverified",
        source_url: officialUrl,
      });

      const closingDate = isoDate(role.closing_date_raw);
      let cycleStatus = parseCycleStatus(role.cycle_status);
      // Deterministic safety net: a closing date earlier than the digest date
      // means the programme is closed, whatever the researcher labelled it.
      // ISO YYYY-MM-DD strings compare correctly with <.
      if (closingDate && closingDate < date) {
        cycleStatus = "closed";
      }

      replaceDigestCycleObservation(programmeId, {
        recruitment_period: clean(role.recruitment_period),
        opening_date: isoDate(role.opening_date_raw),
        closing_date: closingDate,
        status: cycleStatus,
        observed_in_year: yearOf(date),
        source: `digest ${date}`,
      });

      summary.written++;
    } catch (err) {
      summary.skipped++;
      summary.errors.push(
        `error on ${role.slug || "(no slug)"}: ${(err as Error).message}`,
      );
    }
  }

  return summary;
}
