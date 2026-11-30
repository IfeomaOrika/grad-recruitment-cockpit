import fs from "node:fs/promises";
import path from "node:path";
import { POSTINGS_DIR, todayWAT } from "./paths";
import { parseDigest } from "./parser";
import { syncDigestForDate } from "./syncDb";
import type { ParsedRole } from "./types";

const DATE_FILE = /^(\d{4}-\d{2}-\d{2})\.md$/;

export async function listDigestDates(): Promise<string[]> {
  try {
    const entries = await fs.readdir(POSTINGS_DIR);
    const dates = entries
      .map((f) => f.match(DATE_FILE)?.[1])
      .filter((d): d is string => Boolean(d))
      .sort()
      .reverse();
    return dates;
  } catch {
    return [];
  }
}

export async function readDigest(date: string): Promise<ParsedRole[]> {
  const file = path.join(POSTINGS_DIR, `${date}.md`);
  try {
    const content = await fs.readFile(file, "utf8");
    return parseDigest(content, date);
  } catch {
    return [];
  }
}

export async function todayDigest(): Promise<{
  date: string;
  roles: ParsedRole[];
  exists: boolean;
}> {
  const date = todayWAT();
  const file = path.join(POSTINGS_DIR, `${date}.md`);
  let exists = false;
  try {
    await fs.access(file);
    exists = true;
  } catch {
    exists = false;
  }
  const roles = exists ? await readDigest(date) : [];
  // Keep the structured database in step with today's digest. Idempotent and
  // hash-guarded, so this is a cheap no-op when nothing changed. Never let a DB
  // hiccup break the page render.
  if (exists) {
    try {
      syncDigestForDate(date);
    } catch {
      // ignore: the digest still renders from markdown
    }
  }
  return { date, roles, exists };
}

export async function allRoles(): Promise<ParsedRole[]> {
  const dates = await listDigestDates();
  const out: ParsedRole[] = [];
  const seen = new Set<string>();
  for (const date of dates) {
    const roles = await readDigest(date);
    for (const r of roles) {
      // Dedupe across days, keep the earliest date_sourced
      if (seen.has(r.slug)) continue;
      seen.add(r.slug);
      out.push(r);
    }
  }
  return out;
}

export async function findRoleBySlug(
  slug: string,
): Promise<ParsedRole | null> {
  const all = await allRoles();
  return all.find((r) => r.slug === slug) ?? null;
}
