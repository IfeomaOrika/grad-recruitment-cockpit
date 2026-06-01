/**
 * Cover letter HTML template — same header treatment as the resume (centered
 * name + contact row), but a single-column body of paragraphs.
 *
 * The tailor outputs three short paragraphs and a "— Your Name" sign-off.
 * If a header isn't present in the markdown (the tailor often skips it for
 * cover letters), we synthesize one from caller-provided metadata so every
 * generated PDF has consistent branding.
 */

import {
  type ParsedCoverLetter,
  inlineMd,
} from "../markdown-parse";

export type CoverLetterMeta = {
  name: string;
  roleTitle: string | null;
  contactLine: string | null;
  company: string | null;
};

const COVER_CSS = `
  @page {
    size: A4;
    margin: 0.85in 0.7in;
  }

  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }

  body {
    font-family: "Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif;
    font-size: 11pt;
    line-height: 1.5;
    color: #1a1a1a;
    -webkit-font-smoothing: antialiased;
  }

  .header {
    text-align: center;
    margin-bottom: 22pt;
    padding-bottom: 10pt;
    border-bottom: 0.5pt solid #1a1a1a;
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

  .meta {
    margin-bottom: 14pt;
    color: #444;
    font-size: 10pt;
  }

  .meta .date {
    margin: 0;
  }

  .meta .recipient {
    margin: 4pt 0 0 0;
    color: #1a1a1a;
    font-weight: 600;
  }

  p.greeting {
    margin: 0 0 10pt 0;
  }

  p.body {
    margin: 0 0 10pt 0;
    text-align: left;
  }

  p.signoff {
    margin: 18pt 0 0 0;
  }

  strong { font-weight: 700; color: #1a1a1a; }
  em { font-style: italic; }
  a { color: inherit; text-decoration: none; }
`;

function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderContact(contact: string | null): string {
  if (!contact) return "";
  let html = escapeText(contact.trim());
  html = html.replace(
    /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    (m) => `<a href="mailto:${m}">${m}</a>`,
  );
  html = html.replace(
    /(https?:\/\/[^\s·]+)/g,
    (m) => `<a href="${m}">${m}</a>`,
  );
  return `<p class="contact">${html}</p>`;
}

function todayLong(): string {
  const d = new Date();
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function renderCoverLetterHtml(
  parsed: ParsedCoverLetter,
  meta: CoverLetterMeta,
): string {
  const name = parsed.name ?? meta.name;
  const roleTitle = parsed.roleTitle ?? meta.roleTitle;
  const contact = parsed.contactLine ?? meta.contactLine;

  const headerName = name
    ? `<h1 class="name">${escapeText(name)}</h1>`
    : "";
  const headerRole = roleTitle
    ? `<p class="role">${escapeText(roleTitle)}</p>`
    : "";
  const headerContact = renderContact(contact);

  const date = todayLong();

  // Recipient line — only render if we have a company AND the markdown
  // doesn't already start with one (we treat a comma-terminated greeting as
  // the recipient, e.g. "CookUnity team,").
  const recipient = meta.company
    ? `<p class="recipient">Hiring Team at ${escapeText(meta.company)}</p>`
    : "";

  const greeting = parsed.greeting
    ? `<p class="greeting">${inlineMd(parsed.greeting)}</p>`
    : meta.company
      ? `<p class="greeting">${escapeText(meta.company)} team,</p>`
      : "";

  const body = parsed.paragraphs
    .map((p) => `<p class="body">${inlineMd(p)}</p>`)
    .join("\n");

  const signoff = parsed.signoff
    ? `<p class="signoff">${inlineMd(parsed.signoff)}</p>`
    : `<p class="signoff">— ${escapeText(name)}</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeText(name)} — Cover letter</title>
  <style>${COVER_CSS}</style>
</head>
<body>
  <header class="header">
    ${headerName}
    ${headerRole}
    ${headerContact}
  </header>

  <div class="meta">
    <p class="date">${escapeText(date)}</p>
    ${recipient}
  </div>

  ${greeting}
  ${body}
  ${signoff}
</body>
</html>`;
}
