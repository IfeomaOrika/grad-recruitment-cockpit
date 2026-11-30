/**
 * Local SQLite access for the cockpit.
 *
 * One database file lives at <project>/data/cockpit.db (gitignored). The schema
 * in schema.sql is applied on first open and is idempotent, so there is no
 * migration step to run by hand yet. The connection is cached per-process.
 *
 * better-sqlite3 is synchronous, which is exactly what a local single-user app
 * wants: no pool, no await, fast. It is a native module, so it is marked as a
 * serverExternalPackage in next.config.ts and must only be imported server-side
 * (route handlers and server components), never in a client component.
 */

import Database from "better-sqlite3";
import fs from "node:fs";
import { DATA_DIR, DB_FILE } from "../paths";
import { SCHEMA_SQL } from "./schema";

let db: Database.Database | null = null;

/**
 * Get the shared database connection, creating the data directory, the file,
 * and the schema on first call.
 */
export function getDb(): Database.Database {
  if (db) return db;

  fs.mkdirSync(DATA_DIR, { recursive: true });

  const database = new Database(DB_FILE);
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");

  database.exec(SCHEMA_SQL);

  db = database;
  return db;
}

/** Close the connection (used by scripts and tests; the app rarely needs it). */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
