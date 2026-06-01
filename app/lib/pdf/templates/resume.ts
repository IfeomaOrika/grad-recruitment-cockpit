/**
 * Resume HTML template — print-styled, A4, designed to read like the source
 * resume PDF at ~/Documents/your-resume.pdf.
 *
 * Layout features:
 *   - Centered name (large) + optional role line below.
 *   - Centered contact row (single line, dot-separated).
 *   - Section headers (H2 in markdown) rendered bold, full-width, with a
 *     hairline rule beneath each.
 *   - Professional Experience uses a TWO-COLUMN layout: left ~22% holds the
 *     date range + (optional) location, right ~78% holds role title (bold) +
 *     company (italic) + bullets.
 *   - Bullets render as round discs with tight line-height.
 *   - Body font: system-safe Helvetica/Arial sans-serif, 10.5pt.
 *   - Margins: 0.7in via @page rule.
 *
 * Output is a complete HTML document — set as page content via Playwright's
 * setContent(), then printed to PDF.
 */

import {
  type ParsedResume,
  type ResumeSection,
  type ResumeExperience,
  inlineMd,
} from "../markdown-parse";

const RESUME_CSS = `
  /* Page setup — Playwright honors @page when preferCSSPageSize is true. */
  @page {
    size: A4;
    margin: 0.7in;
  }

  * {
    box-sizing: border-box;
  }

  html, body {
    margin: 0;
    padding: 0;
  }

  body {
    font-family: "Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif;
    font-size: 10.5pt;
    line-height: 1.42;
    color: #1a1a1a;
    -webkit-font-smoothing: antialiased;
  }

  /* Header — name + role + contact */
  .header {
    text-align: center;
    margin-bottom: 18pt;
  }

  .header .name {
    font-size: 22pt;
    font-weight: 700;
    letter-spacing: 0.3pt;
    margin: 0 0 2pt 0;
    line-height: 1.1;
  }

  .header .role {
    font-size: 11.5pt;
    font-weight: 500;
    color: #333;
    margin: 0 0 6pt 0;
    letter-spacing: 0.2pt;
  }

  .header .contact {
    font-size: 9.5pt;
    color: #444;
    margin: 0;
    letter-spacing: 0.1pt;
  }

  .header .contact a {
    color: #444;
    text-decoration: none;
  }

  /* Section */
  section.block {
    margin-top: 12pt;
    page-break-inside: auto;
  }

  /* Short bullets-only sections (Certificates, Education) read better when
     they don't get split across pages — there's rarely enough content to
     justify a break, and an orphan bullet at the top of a page looks bad. */
  section.block.short {
    page-break-inside: avoid;
  }

  section.block:first-of-type {
    margin-top: 0;
  }

  section.block > h2 {
    font-size: 11.5pt;
    font-weight: 700;
    margin: 0 0 4pt 0;
    padding: 0 0 3pt 0;
    border-bottom: 0.5pt solid #1a1a1a;
    color: #1a1a1a;
  }

  /* Paragraph section (e.g. Summary) */
  section.block p {
    margin: 6pt 0 0 0;
    text-align: left;
  }

  /* Bullets-only section (e.g. Core Skills, Certificates) */
  section.block ul.simple {
    list-style: disc;
    padding-left: 16pt;
    margin: 6pt 0 0 0;
  }

  section.block ul.simple > li {
    margin: 2pt 0;
    padding-left: 2pt;
  }

  /* Three-column bullet list (Certificates) — matches the source layout. */
  section.block ul.cols3 {
    list-style: disc;
    padding-left: 16pt;
    margin: 6pt 0 0 0;
    column-count: 3;
    column-gap: 18pt;
    -webkit-column-break-inside: avoid;
  }

  section.block ul.cols3 > li {
    margin: 2pt 0;
    padding-left: 2pt;
    -webkit-column-break-inside: avoid;
    break-inside: avoid;
  }

  /* Experience: two-column row.
     Use fr units so column-gap is taken from the available width instead of
     causing horizontal overflow (which clipped the right column in earlier
     drafts). Right column gets a tiny safety padding so descenders + italics
     never kiss the page edge. */
  .exp {
    display: grid;
    grid-template-columns: 1.1fr 4fr;
    column-gap: 12pt;
    margin-top: 9pt;
    page-break-inside: avoid;
  }

  .exp .right {
    min-width: 0; /* allow content to wrap inside the grid track */
    padding-right: 2pt;
  }

  .exp + .exp {
    margin-top: 10pt;
  }

  .exp .left {
    font-size: 9.5pt;
    color: #444;
    line-height: 1.35;
    padding-top: 1pt;
  }

  .exp .left .date {
    font-weight: 600;
    color: #1a1a1a;
    display: block;
    white-space: nowrap;
  }

  .exp .left .loc {
    display: block;
    margin-top: 2pt;
    color: #666;
    font-size: 9pt;
  }

  .exp .right .role {
    font-weight: 700;
    font-size: 10.5pt;
    color: #1a1a1a;
    margin: 0;
  }

  .exp .right .company {
    font-style: italic;
    color: #333;
    font-size: 10pt;
    margin: 1pt 0 0 0;
  }

  .exp .right ul {
    list-style: disc;
    padding-left: 14pt;
    margin: 5pt 0 0 0;
  }

  .exp .right ul > li {
    margin: 1.5pt 0;
    padding-left: 2pt;
  }

  /* Sub-block under an experience entry (e.g. "Organon..." then bullets) */
  .exp .right .sub {
    margin-top: 5pt;
  }

  .exp .right .sub-heading {
    font-weight: 600;
    font-size: 10pt;
    color: #1a1a1a;
    margin: 0;
  }

  .exp .right .sub ul {
    margin-top: 3pt;
  }

  /* Inline emphasis */
  strong { font-weight: 700; color: #1a1a1a; }
  em { font-style: italic; }
  code {
    font-family: "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 9pt;
    background: #f3f3f3;
    padding: 0 2pt;
    border-radius: 2pt;
  }

  a { color: inherit; text-decoration: none; }

  /* Avoid orphans/widows on bullets */
  li { orphans: 2; widows: 2; }
`;

function renderContact(contact: string | null): string {
  if (!contact) return "";
  // Wrap email + URL substrings as anchors for the PDF (clickable in viewers
  // that support it); strip trailing whitespace.
  const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let html = escapeHtml(contact.trim());
  // Email
  html = html.replace(
    /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    (m) => `<a href="mailto:${m}">${m}</a>`,
  );
  // URL
  html = html.replace(
    /(https?:\/\/[^\s·]+)/g,
    (m) => `<a href="${m}">${m}</a>`,
  );
  return `<p class="contact">${html}</p>`;
}

function renderSection(s: ResumeSection): string {
  if (s.kind === "paragraph") {
    const ps = s.paragraphs.map((p) => `<p>${inlineMd(p)}</p>`).join("");
    return `
      <section class="block">
        <h2>${escapeText(s.title)}</h2>
        ${ps}
      </section>
    `;
  }
  if (s.kind === "bullets") {
    const items = s.bullets.map((b) => `<li>${inlineMd(b)}</li>`).join("");
    // Short tail sections (Education, Certificates) tend to be ~5-10 short
    // bullets — keep them together on one page when possible.
    const isShort =
      s.bullets.length <= 10 &&
      /education|certificat|languages|awards|publications/i.test(s.title);
    // Certificates render as a three-column list to match the source PDF.
    const isCols3 = /^certificat/i.test(s.title) && s.bullets.length >= 3;
    return `
      <section class="block${isShort ? " short" : ""}">
        <h2>${escapeText(s.title)}</h2>
        <ul class="${isCols3 ? "cols3" : "simple"}">${items}</ul>
      </section>
    `;
  }
  // experience
  const entries = s.entries.map(renderExperience).join("");
  return `
    <section class="block">
      <h2>${escapeText(s.title)}</h2>
      ${entries}
    </section>
  `;
}

function renderExperience(e: ResumeExperience): string {
  const left = `
    <div class="left">
      ${e.dateRange ? `<span class="date">${escapeText(e.dateRange)}</span>` : ""}
      ${e.location ? `<span class="loc">${escapeText(e.location)}</span>` : ""}
    </div>
  `;

  const bulletsHtml = e.bullets.length
    ? `<ul>${e.bullets.map((b) => `<li>${inlineMd(b)}</li>`).join("")}</ul>`
    : "";

  const subsHtml = e.subBlocks
    .map(
      (sub) => `
      <div class="sub">
        ${sub.heading ? `<p class="sub-heading">${inlineMd(sub.heading)}</p>` : ""}
        ${
          sub.bullets.length
            ? `<ul>${sub.bullets.map((b) => `<li>${inlineMd(b)}</li>`).join("")}</ul>`
            : ""
        }
      </div>
    `,
    )
    .join("");

  const right = `
    <div class="right">
      ${e.roleTitle ? `<p class="role">${inlineMd(e.roleTitle)}</p>` : ""}
      ${e.company ? `<p class="company">${inlineMd(e.company)}</p>` : ""}
      ${bulletsHtml}
      ${subsHtml}
    </div>
  `;

  return `<div class="exp">${left}${right}</div>`;
}

function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderResumeHtml(parsed: ParsedResume): string {
  const sections = parsed.sections.map(renderSection).join("\n");

  const headerName = parsed.name
    ? `<h1 class="name">${escapeText(parsed.name)}</h1>`
    : "";
  const headerRole = parsed.roleTitle
    ? `<p class="role">${escapeText(parsed.roleTitle)}</p>`
    : "";
  const headerContact = renderContact(parsed.contactLine);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeText(parsed.name || "Resume")}</title>
  <style>${RESUME_CSS}</style>
</head>
<body>
  <header class="header">
    ${headerName}
    ${headerRole}
    ${headerContact}
  </header>
  ${sections}
</body>
</html>`;
}
