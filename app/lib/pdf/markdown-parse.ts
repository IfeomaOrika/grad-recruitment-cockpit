/**
 * Lightweight, structure-aware markdown parser tuned for the resume + cover
 * letter format the tailor produces.
 *
 * The tailor's output is predictable:
 *
 *   # <Name> — <Role/Title>
 *   <contact line>
 *
 *   ## <Section name>
 *   ...content...
 *
 *   ### YYYY – YYYY · Role, Company (Location)
 *   - bullet
 *   - bullet
 *
 * For Professional Experience we want a structured layout, so we parse H3s
 * into { dateRange, roleTitle, company, location, bullets, subHeadings }.
 *
 * We don't need a full CommonMark engine — just enough to power the resume
 * and cover letter PDF templates.
 */

export type ResumeBullet = string;

export type ResumeSubBlock = {
  // A bold/italic line that appears under an H3 (e.g. "**Organon (subsidiary
  // of Merck Pharmaceuticals) and American Pharmaceutical**" or "Calvary —
  // AI Community Manager"). Carries its own bullets.
  heading: string;
  bullets: ResumeBullet[];
};

export type ResumeExperience = {
  // Left-column bits.
  dateRange: string; // e.g. "2025 – Present" or "02/2020 – 01/2021"
  location: string | null; // optional, parsed from the trailing "(Location)"
  // Right-column bits.
  roleTitle: string; // bold line — e.g. "Growth Product Manager"
  company: string | null; // italic line — e.g. "SearchAtlas (Remote, US)"
  bullets: ResumeBullet[];
  subBlocks: ResumeSubBlock[];
  rawHeading: string; // for debugging
};

export type ResumeSection =
  | { kind: "paragraph"; title: string; paragraphs: string[] }
  | { kind: "bullets"; title: string; bullets: ResumeBullet[] }
  | { kind: "experience"; title: string; entries: ResumeExperience[] };

export type ParsedResume = {
  name: string;
  roleTitle: string | null;
  contactLine: string | null;
  sections: ResumeSection[];
};

/**
 * Inline markdown → HTML for content inside paragraphs / bullets. Mirrors
 * `lib/md.ts` but kept local so this module stays self-contained.
 */
export function inlineMd(text: string): string {
  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const escapeAttr = (s: string) => escapeHtml(s).replace(/"/g, "&quot;");

  let out = escapeHtml(text);
  // Links [text](url)
  out = out.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_m, label: string, url: string) =>
      `<a href="${escapeAttr(url)}">${label}</a>`,
  );
  // Bold **x**
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // Italic *x*
  out = out.replace(/(^|[^*])\*([^*\n]+)\*([^*]|$)/g, "$1<em>$2</em>$3");
  // Inline code `x`
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  return out;
}

/**
 * Strip `**` / `*` wrappers — for cases where we want the literal text without
 * the rendered emphasis (e.g. parsing the role/company line out of an H3).
 */
function stripEmphasis(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2")
    .trim();
}

/**
 * Parse an H3 heading from Professional Experience.
 *
 * Expected canonical form:
 *   "2025 – Present · Growth Product Manager, SearchAtlas (Remote, US)"
 *   "02/2020 – 01/2021 · Associate Product Manager, The Fepreneur (Remote, Nigeria)"
 *   "2022 – Present · Fentbook — Product Owner"
 *
 * Strategy:
 *   - Split on the FIRST " · " (bullet) to separate dateRange from the rest.
 *   - From the right side, peel off a trailing "(...)" as location.
 *   - Then split on the LAST ", " to separate role title from company.
 *   - Fallbacks if any of these aren't present (e.g. project entries).
 */
export function parseExperienceHeading(
  raw: string,
): Pick<ResumeExperience, "dateRange" | "roleTitle" | "company" | "location"> {
  const heading = stripEmphasis(raw).trim();

  // Find the first " · " (middle dot separator). The tailor consistently uses
  // " · " between dateRange and the role/company/location section. We check
  // it first, then fall back to em-dash, then en-dash. We must NOT split on
  // the first en-dash, because en-dashes appear inside date ranges (e.g.
  // "2025 – Present").
  let dateRange = "";
  let rest = heading;
  const dotIdx = heading.indexOf(" · ");
  if (dotIdx !== -1) {
    dateRange = heading.slice(0, dotIdx).trim();
    rest = heading.slice(dotIdx + 3).trim();
  } else {
    const emIdx = heading.indexOf(" — ");
    if (emIdx !== -1) {
      dateRange = heading.slice(0, emIdx).trim();
      rest = heading.slice(emIdx + 3).trim();
    } else {
      // Last resort: split on the SECOND en-dash if there's one, since the
      // first is consumed by the date range.
      const enFirst = heading.indexOf(" – ");
      const enSecond =
        enFirst === -1 ? -1 : heading.indexOf(" – ", enFirst + 3);
      if (enSecond !== -1) {
        dateRange = heading.slice(0, enSecond).trim();
        rest = heading.slice(enSecond + 3).trim();
      }
    }
  }

  // Pull off trailing "(...)" as location.
  let location: string | null = null;
  const locMatch = rest.match(/^(.*)\s*\(([^()]+)\)\s*$/);
  if (locMatch) {
    rest = locMatch[1].trim();
    location = locMatch[2].trim();
  }

  // Split on the LAST ", " into roleTitle, company.
  let roleTitle = rest;
  let company: string | null = null;
  const lastComma = rest.lastIndexOf(", ");
  if (lastComma !== -1) {
    roleTitle = rest.slice(0, lastComma).trim();
    company = rest.slice(lastComma + 2).trim();
  }

  return { dateRange, roleTitle, company, location };
}

type RawBlock =
  | { kind: "h1"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "h3"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "blank" };

function tokenize(src: string): RawBlock[] {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const blocks: RawBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const text = h[2].trim();
      if (level === 1) blocks.push({ kind: "h1", text });
      else if (level === 2) blocks.push({ kind: "h2", text });
      else blocks.push({ kind: "h3", text });
      i++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const m = line.match(/^\s*[-*]\s+(.*)$/)!;
      blocks.push({ kind: "bullet", text: m[1] });
      i++;
      continue;
    }
    if (line.trim() === "") {
      blocks.push({ kind: "blank" });
      i++;
      continue;
    }
    // Collect a paragraph (contiguous non-blank, non-heading, non-bullet lines).
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i])
    ) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push({ kind: "paragraph", text: pLines.join(" ").trim() });
  }
  return blocks;
}

/**
 * Decide whether a section should be rendered as "experience" (two-column) or
 * a simpler bullets / paragraph layout. The tailor groups Professional
 * Experience and Projects under H3s with date prefixes; everything else is
 * paragraphs and/or bullets.
 */
function isExperienceSectionTitle(title: string): boolean {
  const t = title.toLowerCase();
  return /experience|projects/.test(t);
}

export function parseResume(md: string): ParsedResume {
  const blocks = tokenize(md);

  let name = "";
  let roleTitle: string | null = null;
  let contactLine: string | null = null;

  // Pull H1 + first paragraph as header.
  let cursor = 0;
  while (cursor < blocks.length && blocks[cursor].kind === "blank") cursor++;
  if (cursor < blocks.length && blocks[cursor].kind === "h1") {
    const headingText = (blocks[cursor] as { text: string }).text;
    // "Name — Role/Title" — split on em-dash, en-dash, or " - "
    const m = headingText.match(/^(.*?)\s*[—–-]\s+(.*)$/);
    if (m) {
      name = m[1].trim();
      roleTitle = m[2].trim();
    } else {
      name = headingText.trim();
    }
    cursor++;
  }
  while (cursor < blocks.length && blocks[cursor].kind === "blank") cursor++;
  if (cursor < blocks.length && blocks[cursor].kind === "paragraph") {
    contactLine = (blocks[cursor] as { text: string }).text;
    cursor++;
  }

  // Walk the rest, grouping by H2.
  const sections: ResumeSection[] = [];
  let i = cursor;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.kind === "blank") {
      i++;
      continue;
    }
    if (b.kind === "h2") {
      const title = b.text;
      i++;
      // Collect everything up to the next h2 (or end).
      const inner: RawBlock[] = [];
      while (i < blocks.length && blocks[i].kind !== "h2") {
        inner.push(blocks[i]);
        i++;
      }
      sections.push(buildSection(title, inner));
      continue;
    }
    // Stray block before any H2 — skip.
    i++;
  }

  return { name, roleTitle, contactLine, sections };
}

function buildSection(title: string, inner: RawBlock[]): ResumeSection {
  // Has any H3? If so this is either an "experience" (two-column) section or
  // a sub-headed bullets section. We treat it as experience whenever the
  // section title is Experience or Projects.
  const hasH3 = inner.some((b) => b.kind === "h3");

  if (hasH3 && isExperienceSectionTitle(title)) {
    return {
      kind: "experience",
      title,
      entries: buildExperienceEntries(inner),
    };
  }

  // Bulleted-only section (e.g. Core Skills, Certificates)?
  const onlyBullets = inner.every(
    (b) => b.kind === "bullet" || b.kind === "blank",
  );
  if (onlyBullets) {
    const bullets = inner
      .filter((b): b is { kind: "bullet"; text: string } => b.kind === "bullet")
      .map((b) => b.text);
    return { kind: "bullets", title, bullets };
  }

  // Otherwise treat as paragraph (e.g. Summary).
  const paragraphs = inner
    .filter((b): b is { kind: "paragraph"; text: string } => b.kind === "paragraph")
    .map((b) => b.text);
  return { kind: "paragraph", title, paragraphs };
}

function buildExperienceEntries(inner: RawBlock[]): ResumeExperience[] {
  const entries: ResumeExperience[] = [];
  let i = 0;
  while (i < inner.length) {
    const b = inner[i];
    if (b.kind !== "h3") {
      i++;
      continue;
    }
    const headingText = b.text;
    const head = parseExperienceHeading(headingText);
    const bullets: ResumeBullet[] = [];
    const subBlocks: ResumeSubBlock[] = [];
    let currentSub: ResumeSubBlock | null = null;
    i++;
    while (i < inner.length && inner[i].kind !== "h3") {
      const inn = inner[i];
      if (inn.kind === "bullet") {
        if (currentSub) currentSub.bullets.push(inn.text);
        else bullets.push(inn.text);
      } else if (inn.kind === "paragraph") {
        // A paragraph under an experience heading typically is a bold
        // sub-heading that introduces a sub-block of bullets.
        const stripped = stripEmphasis(inn.text);
        // Heuristic: short, looks like a heading (no period at end).
        if (
          inn.text.startsWith("**") ||
          (stripped.length < 120 && !/\.$/.test(stripped))
        ) {
          currentSub = { heading: stripped, bullets: [] };
          subBlocks.push(currentSub);
        } else {
          // Stray paragraph — append as-is into the leading bullet list as
          // a non-bullet line. We don't have a slot for it in the model,
          // so wrap as a degenerate sub-block.
          subBlocks.push({ heading: stripped, bullets: [] });
          currentSub = null;
        }
      }
      i++;
    }
    entries.push({ ...head, bullets, subBlocks, rawHeading: headingText });
  }
  return entries;
}

/* ----------------------------- Cover letter ----------------------------- */

export type ParsedCoverLetter = {
  name: string | null;
  roleTitle: string | null;
  contactLine: string | null;
  greeting: string | null; // first paragraph if it looks like "<Company> team,"
  paragraphs: string[]; // body paragraphs (greeting excluded)
  signoff: string | null; // last paragraph if it starts with "—"
};

export function parseCoverLetter(md: string): ParsedCoverLetter {
  const blocks = tokenize(md);
  let name: string | null = null;
  let roleTitle: string | null = null;
  let contactLine: string | null = null;

  let cursor = 0;
  while (cursor < blocks.length && blocks[cursor].kind === "blank") cursor++;
  // Optional H1 (some cover letters have a header, but the candidate's tailor
  // typically just outputs the body — handle both).
  if (cursor < blocks.length && blocks[cursor].kind === "h1") {
    const headingText = (blocks[cursor] as { text: string }).text;
    const m = headingText.match(/^(.*?)\s*[—–-]\s+(.*)$/);
    if (m) {
      name = m[1].trim();
      roleTitle = m[2].trim();
    } else {
      name = headingText.trim();
    }
    cursor++;
    while (cursor < blocks.length && blocks[cursor].kind === "blank") cursor++;
    if (cursor < blocks.length && blocks[cursor].kind === "paragraph") {
      contactLine = (blocks[cursor] as { text: string }).text;
      cursor++;
    }
  }

  const paragraphs: string[] = [];
  for (let i = cursor; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "paragraph") paragraphs.push(b.text);
  }

  let greeting: string | null = null;
  let signoff: string | null = null;
  if (paragraphs.length > 0) {
    const first = paragraphs[0].trim();
    // Greeting: short, ends with a comma, no period mid-sentence.
    if (/,\s*$/.test(first) && first.length < 80) {
      greeting = first;
      paragraphs.shift();
    }
  }
  if (paragraphs.length > 0) {
    const last = paragraphs[paragraphs.length - 1].trim();
    if (/^[—–-]\s*/.test(last)) {
      signoff = last;
      paragraphs.pop();
    }
  }

  return { name, roleTitle, contactLine, greeting, paragraphs, signoff };
}
