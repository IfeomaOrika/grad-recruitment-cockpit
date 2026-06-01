import fs from "node:fs/promises";
import { APPLICATIONS_DIR, STATUS_FILE } from "./paths";
import type { Outcome, RoleStatus, StatusFile } from "./types";
import type { ParsedRole } from "./types";

const EMPTY: StatusFile = { version: 1, roles: {} };

let writeQueue: Promise<void> = Promise.resolve();

async function ensureDir() {
  try {
    await fs.mkdir(APPLICATIONS_DIR, { recursive: true });
  } catch {
    // ignore
  }
}

export async function loadStatus(): Promise<StatusFile> {
  try {
    const raw = await fs.readFile(STATUS_FILE, "utf8");
    const parsed = JSON.parse(raw) as StatusFile;
    if (!parsed.roles) parsed.roles = {};
    parsed.version = 1;
    return parsed;
  } catch {
    return { ...EMPTY, roles: {} };
  }
}

export async function saveStatus(status: StatusFile): Promise<void> {
  // Serialize writes to avoid a torn write under concurrent requests.
  const next = writeQueue.then(async () => {
    await ensureDir();
    const tmp = STATUS_FILE + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(status, null, 2), "utf8");
    await fs.rename(tmp, STATUS_FILE);
  });
  writeQueue = next.catch(() => {});
  return next;
}

export function emptyRoleStatus(role: ParsedRole): RoleStatus {
  return {
    company: role.company,
    title: role.title,
    apply_url: role.apply_url,
    date_sourced: role.date_sourced,
    favorite: false,
    applied: false,
    applied_at: null,
    outcome: null,
    notes: "",
    resume_versions: [],
    cover_letter_versions: [],
  };
}

export async function getOrInit(
  status: StatusFile,
  role: ParsedRole,
): Promise<RoleStatus> {
  let entry = status.roles[role.slug];
  if (!entry) {
    entry = emptyRoleStatus(role);
    status.roles[role.slug] = entry;
  }
  return entry;
}

export type StatusPatch = Partial<{
  favorite: boolean;
  applied: boolean;
  outcome: Outcome | null;
  notes: string;
}>;

export async function patchRoleStatus(
  slug: string,
  role: ParsedRole | null,
  patch: StatusPatch,
): Promise<RoleStatus> {
  const status = await loadStatus();
  let entry = status.roles[slug];
  if (!entry) {
    if (!role) {
      throw new Error(
        `No status record for slug ${slug} and no role context provided.`,
      );
    }
    entry = emptyRoleStatus(role);
    status.roles[slug] = entry;
  }

  if (typeof patch.favorite === "boolean") entry.favorite = patch.favorite;
  if (typeof patch.applied === "boolean") {
    entry.applied = patch.applied;
    entry.applied_at = patch.applied ? new Date().toISOString() : null;
  }
  if (patch.outcome !== undefined) entry.outcome = patch.outcome;
  if (typeof patch.notes === "string") entry.notes = patch.notes;

  await saveStatus(status);
  return entry;
}
