/**
 * Your eligibility profile - the single yardstick every programme is measured
 * against in Phase 2.
 *
 * Source of truth is config/eligibility-profile.md (gitignored, personal). On
 * first read, if the profile table is empty and that file exists, we parse its
 * YAML front-matter and seed the single profile row. After that the database is
 * authoritative; edit the file and delete data/cockpit.db to re-seed, or update
 * through the app once Phase 2 adds that screen.
 */

import fs from "node:fs";
import matter from "gray-matter";
import { getDb } from "./index";
import { ELIGIBILITY_PROFILE } from "../paths";
import type { EligibilityProfileRow, NyscStatus } from "./types";

const VALID_NYSC: NyscStatus[] = [
  "completed",
  "in-progress",
  "not-started",
  "exempt",
];

type ProfileInput = Omit<EligibilityProfileRow, "id" | "updated_at">;

/** Parse the YAML front-matter of eligibility-profile.md into profile fields. */
export function parseProfileMarkdown(raw: string): ProfileInput {
  const { data } = matter(raw);

  const str = (v: unknown): string | null =>
    v === undefined || v === null || v === "" ? null : String(v).trim();

  // YAML parses an unquoted ISO date (date_of_birth: 2001-12-15) into a JS Date.
  // Normalise any Date back to a YYYY-MM-DD string; pass strings through.
  const isoDate = (v: unknown): string | null => {
    if (v === undefined || v === null || v === "") return null;
    if (v instanceof Date && !Number.isNaN(v.getTime())) {
      return v.toISOString().slice(0, 10);
    }
    return String(v).trim();
  };

  const num = (v: unknown): number | null => {
    if (v === undefined || v === null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const bool = (v: unknown): 0 | 1 | null => {
    if (v === undefined || v === null || v === "") return null;
    if (typeof v === "boolean") return v ? 1 : 0;
    const s = String(v).toLowerCase().trim();
    if (["true", "yes", "y", "1"].includes(s)) return 1;
    if (["false", "no", "n", "0"].includes(s)) return 0;
    return null;
  };

  const nyscRaw = str(data.nysc_status)?.toLowerCase();
  const nysc_status =
    nyscRaw && VALID_NYSC.includes(nyscRaw as NyscStatus)
      ? (nyscRaw as NyscStatus)
      : null;

  return {
    full_name: str(data.full_name),
    degree: str(data.degree),
    discipline: str(data.discipline),
    institution: str(data.institution),
    graduation_year: num(data.graduation_year),
    class_of_degree: str(data.class_of_degree),
    nysc_status,
    date_of_birth: isoDate(data.date_of_birth),
    citizenship: str(data.citizenship),
    residency: str(data.residency),
    willing_to_relocate: bool(data.willing_to_relocate),
  };
}

/** Insert or update the single profile row (id = 1). */
export function upsertProfile(input: ProfileInput): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO eligibility_profile
       (id, full_name, degree, discipline, institution, graduation_year,
        class_of_degree, nysc_status, date_of_birth, citizenship, residency,
        willing_to_relocate, updated_at)
     VALUES
       (1, @full_name, @degree, @discipline, @institution, @graduation_year,
        @class_of_degree, @nysc_status, @date_of_birth, @citizenship, @residency,
        @willing_to_relocate, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
        full_name = excluded.full_name,
        degree = excluded.degree,
        discipline = excluded.discipline,
        institution = excluded.institution,
        graduation_year = excluded.graduation_year,
        class_of_degree = excluded.class_of_degree,
        nysc_status = excluded.nysc_status,
        date_of_birth = excluded.date_of_birth,
        citizenship = excluded.citizenship,
        residency = excluded.residency,
        willing_to_relocate = excluded.willing_to_relocate,
        updated_at = datetime('now')`,
  ).run(input);
}

/** Seed the profile from the config markdown if the table is empty. */
function seedProfileIfEmpty(): void {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM eligibility_profile WHERE id = 1")
    .get();
  if (existing) return;

  let raw: string;
  try {
    raw = fs.readFileSync(ELIGIBILITY_PROFILE, "utf8");
  } catch {
    return; // no config file yet; nothing to seed
  }
  upsertProfile(parseProfileMarkdown(raw));
}

/** Get the eligibility profile, seeding from config on first call. */
export function getProfile(): EligibilityProfileRow | null {
  seedProfileIfEmpty();
  const db = getDb();
  return (
    (db
      .prepare("SELECT * FROM eligibility_profile WHERE id = 1")
      .get() as EligibilityProfileRow | undefined) ?? null
  );
}
