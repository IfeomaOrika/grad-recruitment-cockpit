import matter from "gray-matter";
import type { ParsedRole } from "./types";

// Section headings we recognize at the top level (## )
const FRONT_MATTER_FIELDS: Record<string, keyof ParsedRole | "skip"> = {
  "**Status:**": "status_text",
  "**Board / source:**": "board",
  "**Board:**": "board",
  "**Source:**": "board",
  "**Location:**": "location",
  "**Comp:**": "comp",
  "**Posted:**": "posted",
  "**One-line pitch:**": "pitch",
  "**Match notes:**": "match_notes",
  // --- Graduate-recruitment single-value fields (Phase 1) ---
  "**Sector:**": "sector",
  "**Programme type:**": "programme_type",
  "**Genuine programme:**": "genuine_raw",
  "**Relocation:**": "relocation",
  "**Required degree:**": "required_degree",
  "**Acceptable disciplines:**": "acceptable_disciplines",
  "**Minimum class:**": "min_grade",
  "**Graduation years:**": "graduation_year_rule",
  "**NYSC:**": "nysc_rule",
  "**Age limit:**": "age_limit",
  "**Experience:**": "experience_required",
  "**Citizenship / residency:**": "citizenship_residency",
  "**Recruitment period:**": "recruitment_period",
  "**Opens:**": "opening_date_raw",
  "**Closes:**": "closing_date_raw",
  "**Cycle status:**": "cycle_status",
  "**Official link:**": "official_url",
  "**Last verified:**": "date_last_verified",
};

const LIST_FIELDS: Record<string, keyof ParsedRole> = {
  "**Top responsibilities (3–5):**": "responsibilities",
  "**Top responsibilities:**": "responsibilities",
  "**Responsibilities:**": "responsibilities",
  "**Must-have requirements:**": "must_have",
  "**Must-haves:**": "must_have",
  "**Nice-to-haves:**": "nice_to_have",
  "**Tech/tools mentioned:**": "tech",
  "**Tech / tools mentioned:**": "tech",
  "**Tech:**": "tech",
  "**AI leverage hooks:**": "ai_leverage",
  // --- Graduate-recruitment list fields (Phase 1) ---
  "**What the programme involves:**": "responsibilities",
  "**Key eligibility (summary):**": "must_have",
};

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip diacritics
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function buildSlug(company: string, title: string): string {
  return `${slugify(company)}-${slugify(title)}`;
}

/**
 * Parse a daily digest markdown file. Returns roles in order. Skipped/unreachable
 * sections are dropped (we only care about the numbered role sections).
 */
export function parseDigest(
  fileContent: string,
  dateSourced: string,
): ParsedRole[] {
  const { content } = matter(fileContent);
  const lines = content.split("\n");

  // Find every "## N. [Title — Company](url)" or "### N. [Title — Company](url)"
  // heading and where it ends.
  //
  // The digest contains several non-role section dividers we must skip past
  // without ending the parse:
  //   - "## Shortfall note"
  //   - "## Carryover (still live)"
  //   - "## Net-new today"
  //   - "## Carryover dropouts (no longer live)"
  //   - "## Skipped (with reason)"
  //   - "## Audit notes"
  //   - "## Sources unreachable today"
  //
  // Roles can appear under either ## or ### depending on the section, so we
  // accept both. Numbering is monotonic across Carryover + Net-new sections.
  //
  // The parse boundary for a role's body is the NEXT role heading (or end of
  // file). Non-role ## / ### headings that fall between two role headings
  // are simply skipped — they don't terminate parsing and they don't belong
  // to any role.
  //
  // We DO want to stop appending bullets to a role's body when we hit one of
  // the "terminal" non-role sections (`## Skipped`, `## Carryover dropouts`,
  // `## Audit notes`, `## Sources unreachable today`) so that bullets under
  // those headings don't get misattributed to the previous numbered role.
  // Trailing tags after the URL (e.g. `[UPDATED]`, `[CARRYOVER FROM 2026-04-29]`,
  // backtick-wrapped variants) are allowed and ignored — anything that's not
  // another ## / ### heading on the same line is fine.
  const ROLE_HEADING = /^#{2,3}\s+(\d+)\.\s+\[(.+?)\]\(([^)]+)\).*$/;
  const TERMINAL_SECTION_RE =
    /^##\s+(Skipped|Carryover dropouts|Dropped|Closed|Expired|Audit notes|Sources unreachable)/i;

  type RoleStart = {
    index: number;
    titleAndCompany: string;
    url: string;
    startLine: number;
  };

  const starts: RoleStart[] = [];
  let endLine = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(ROLE_HEADING);
    if (m) {
      starts.push({
        index: parseInt(m[1], 10),
        titleAndCompany: m[2].trim(),
        url: m[3].trim(),
        startLine: i,
      });
      continue;
    }
    // Hard-stop the role list when we hit a terminal section like
    // "## Skipped" — those bullets are not role bodies.
    if (starts.length > 0 && TERMINAL_SECTION_RE.test(line)) {
      endLine = i;
      break;
    }
    // Any OTHER non-role ## / ### heading (e.g. "## Net-new today",
    // "## Carryover (still live)", "## Shortfall note") is a section
    // divider — skip past it without breaking out.
  }

  const roles: ParsedRole[] = [];

  for (let r = 0; r < starts.length; r++) {
    const s = starts[r];
    const roleEnd = r + 1 < starts.length ? starts[r + 1].startLine : endLine;
    const block = lines.slice(s.startLine, roleEnd);
    const rawMarkdown = block.join("\n").trim();

    // Title — Company. Use the LAST em-dash or " - " or " — " split, since
    // titles can contain hyphens. Prefer em-dash; fall back to " - ".
    const tac = s.titleAndCompany;
    let title = tac;
    let company = "Unknown";
    const emDashIdx = tac.lastIndexOf(" — ");
    const enDashIdx = tac.lastIndexOf(" – ");
    const dashIdx = tac.lastIndexOf(" - ");
    const splitIdx = Math.max(emDashIdx, enDashIdx, dashIdx);
    if (splitIdx !== -1) {
      title = tac.slice(0, splitIdx).trim();
      // Determine which separator was used
      const sepLen =
        emDashIdx === splitIdx
          ? " — ".length
          : enDashIdx === splitIdx
            ? " – ".length
            : " - ".length;
      company = tac.slice(splitIdx + sepLen).trim();
    }

    const role: ParsedRole = {
      slug: buildSlug(company, title),
      index: s.index,
      date_sourced: dateSourced,
      title,
      company,
      apply_url: s.url,
      status_text: null,
      board: null,
      location: null,
      comp: null,
      posted: null,
      pitch: null,
      responsibilities: [],
      must_have: [],
      nice_to_have: [],
      tech: [],
      ai_leverage: [],
      match_notes: null,
      flags: [],
      raw_markdown: rawMarkdown,
    };

    // Parse the bullet list. Each top-level bullet starts with "- ".
    // Sub-bullets (responsibilities etc.) are indented "  - " or "    - ".
    let i = 1; // skip heading line
    while (i < block.length) {
      const line = block[i];
      const trimmed = line.trim();

      if (!trimmed.startsWith("- ")) {
        i++;
        continue;
      }

      const content = trimmed.slice(2).trim();

      // Match "**Field:** value" patterns.
      let matched = false;

      for (const [key, field] of Object.entries(FRONT_MATTER_FIELDS)) {
        if (content.startsWith(key)) {
          const value = content.slice(key.length).trim();
          if (field !== "skip") {
            (role as unknown as Record<string, unknown>)[field as string] =
              value;
          }
          matched = true;
          break;
        }
      }

      if (!matched) {
        for (const [key, field] of Object.entries(LIST_FIELDS)) {
          if (content.startsWith(key)) {
            // The value can be inline or in nested bullets that follow.
            const inline = content.slice(key.length).trim();
            const items: string[] = [];
            if (inline && inline !== "" && inline.toLowerCase() !== "not specified.") {
              // Sometimes the list is on the same line, comma-separated.
              // But often the inline bit is "Not stated." or empty — check.
              if (
                !/^not (stated|specified|disclosed)\.?$/i.test(inline) &&
                !/^`?\[?JD UNVERIFIED/i.test(inline)
              ) {
                items.push(inline);
              }
            }
            // Collect indented bullets that follow (until we hit a non-indented line)
            let j = i + 1;
            while (j < block.length) {
              const subLine = block[j];
              if (subLine.startsWith("  - ") || subLine.startsWith("    - ")) {
                const subContent = subLine.replace(/^\s+- /, "").trim();
                if (subContent) items.push(subContent);
                j++;
              } else if (subLine.trim() === "") {
                // Allow blank lines between bullets
                j++;
              } else {
                break;
              }
            }
            (role as unknown as Record<string, unknown>)[field as string] = items;
            i = j;
            matched = true;
            break;
          }
        }
      }

      if (!matched) {
        i++;
      } else if (
        !Object.keys(LIST_FIELDS).some((k) => content.startsWith(k))
      ) {
        i++;
      }
    }

    // Compute flags from the comp / location / match_notes text.
    role.flags = computeFlags(role);

    roles.push(role);
  }

  return roles;
}

function computeFlags(role: ParsedRole): string[] {
  const flags = new Set<string>();
  const haystacks = [role.comp, role.location, role.match_notes].filter(
    Boolean,
  ) as string[];
  const text = haystacks.join(" ").toUpperCase();

  const knownFlags = [
    "BELOW FLOOR",
    "COMP UNKNOWN",
    "OVERLAP-OK",
    "OVERLAP-AMER",
    "OVERLAP-FLAG",
    "GEO-VERIFY",
    "FOUNDER-OVERRIDE-CANDIDATE",
    "JD UNVERIFIED",
    "UPDATED",
  ];
  for (const f of knownFlags) {
    if (text.includes(f)) flags.add(f);
  }

  // AI-leverage chip if there are AI hooks
  if (role.ai_leverage.length > 0) flags.add("AI-LEVERAGE");

  return Array.from(flags);
}
