import path from "node:path";
import os from "node:os";

// Base of the JobHunt workspace. The app lives at <ROOT>/app, so go one up.
export const HUNT_ROOT = path.resolve(process.cwd(), "..");

export const POSTINGS_DIR = path.join(HUNT_ROOT, "postings");
export const APPLICATIONS_DIR = path.join(HUNT_ROOT, "applications");
export const STATUS_FILE = path.join(APPLICATIONS_DIR, "status.json");
export const CONFIG_DIR = path.join(HUNT_ROOT, "config");
export const MASTER_DIR = path.join(HUNT_ROOT, "master");
export const AGENTS_DIR = path.join(HUNT_ROOT, ".claude", "agents");
export const SCRIPTS_DIR = path.join(HUNT_ROOT, "scripts");
// Where the local database and other generated state live. Gitignored.
export const DATA_DIR = path.join(HUNT_ROOT, "data");

export const HUNT_PROFILE = path.join(CONFIG_DIR, "hunt-profile.md");
export const MASTER_RESUME = path.join(MASTER_DIR, "resume.md");
export const TAILOR_AGENT = path.join(AGENTS_DIR, "resume-cover-tailor.md");
// The editable, personal eligibility profile (gitignored). The example
// template that ships with the repo is eligibility-profile.example.md.
export const ELIGIBILITY_PROFILE = path.join(
  CONFIG_DIR,
  "eligibility-profile.md",
);
// The local SQLite database file (gitignored).
export const DB_FILE = path.join(DATA_DIR, "cockpit.db");

export function todayWAT(): string {
  // System date in YYYY-MM-DD. The launchd job runs at 07:00 WAT,
  // and the user is in WAT, so the system date matches WAT date.
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function homeRelative(p: string): string {
  const home = os.homedir();
  return p.startsWith(home) ? p.replace(home, "~") : p;
}
