/**
 * Sync a daily digest into the database.
 *
 * The markdown digest is the source the researcher writes; this reads it, parses
 * it, and ingests the structured rows. A content hash stored in the `meta` table
 * means re-syncing the same unchanged digest is a cheap no-op, so it is safe to
 * call on every page view and after every run.
 *
 * Server-only (filesystem + SQLite). Never import from a client component.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { POSTINGS_DIR } from "./paths";
import { parseDigest } from "./parser";
import { ingestParsedRoles, type IngestSummary } from "./ingest";
import { getDb } from "./db/index";

export interface SyncResult extends IngestSummary {
  date: string;
  changed: boolean; // false when the digest was unchanged since last sync
}

function readMeta(key: string): string | null {
  const row = getDb()
    .prepare("SELECT value FROM meta WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

function writeMeta(key: string, value: string): void {
  getDb()
    .prepare(
      "INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(key, value);
}

/**
 * Parse and ingest the digest for `date` into the database, unless it is
 * unchanged since the last sync. Returns a summary; `changed` is false on a
 * no-op. Missing digest file is a no-op, not an error.
 */
export function syncDigestForDate(date: string): SyncResult {
  const empty: SyncResult = {
    date,
    changed: false,
    total: 0,
    written: 0,
    skipped: 0,
    errors: [],
  };

  const file = path.join(POSTINGS_DIR, `${date}.md`);
  let content: string;
  try {
    content = fs.readFileSync(file, "utf8");
  } catch {
    return empty; // no digest for this date yet
  }

  const hash = crypto.createHash("sha256").update(content).digest("hex");
  const metaKey = `ingest_hash:${date}`;
  if (readMeta(metaKey) === hash) {
    return empty; // already ingested this exact content
  }

  const roles = parseDigest(content, date);
  const summary = ingestParsedRoles(roles, date);
  writeMeta(metaKey, hash);

  return { date, changed: true, ...summary };
}
