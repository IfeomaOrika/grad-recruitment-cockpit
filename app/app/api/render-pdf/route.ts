/**
 * POST /api/render-pdf
 *
 * Render a generated resume or cover letter to a PDF on disk.
 *
 * Request body:
 *   {
 *     slug: string,           // role slug, e.g. "cookunity-product-manager-b2b"
 *     type: "resume" | "cover-letter",
 *     version?: string,       // optional — defaults to <type>.md, can be e.g. "resume.v2.md"
 *   }
 *
 * Response:
 *   { pdf_url: "/api/applications/<slug>/file/<filename>.pdf", pdf_filename: string }
 */

import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { APPLICATIONS_DIR } from "@/lib/paths";
import { findRoleBySlug } from "@/lib/postings";
import { loadStatus } from "@/lib/status";
import { renderPdf } from "@/lib/pdf/render";
import { renderResumeHtml } from "@/lib/pdf/templates/resume";
import {
  renderCoverLetterHtml,
  type CoverLetterMeta,
} from "@/lib/pdf/templates/cover-letter";
import { parseResume, parseCoverLetter } from "@/lib/pdf/markdown-parse";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SLUG_RE = /^[a-zA-Z0-9._-]+$/;
const FILE_RE = /^[a-zA-Z0-9._-]+\.md$/;

const Body = z.object({
  slug: z.string().regex(SLUG_RE, "Invalid slug"),
  type: z.enum(["resume", "cover-letter"]),
  version: z.string().regex(FILE_RE).optional(),
});

/**
 * Master fallback contact line — used only if neither the markdown nor the
 * status entry give us anything. Pulled from the master resume top.
 */
const FALLBACK_NAME = "Your Name";
const FALLBACK_CONTACT =
  "you@example.com · https://www.linkedin.com/in/your-handle/ · Your City, Country (remote)";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { slug, type, version } = parsed.data;

  // Resolve the source markdown.
  const baseFilename = `${type}.md`;
  const mdFilename = version ?? baseFilename;
  const dir = path.join(APPLICATIONS_DIR, slug);
  const mdPath = path.join(dir, mdFilename);

  // Defensive: ensure mdPath stays inside dir.
  if (!mdPath.startsWith(dir + path.sep) && mdPath !== path.join(dir, mdFilename)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  let md: string;
  try {
    md = await fs.readFile(mdPath, "utf8");
  } catch {
    return NextResponse.json(
      { error: `Source markdown not found: ${mdFilename}` },
      { status: 404 },
    );
  }

  // Pull metadata for the header (cover letter especially needs the company
  // for the "Hiring Team at <Company>" recipient line).
  const role = await findRoleBySlug(slug);
  const status = await loadStatus();
  const statusEntry = status.roles[slug];
  const company =
    role?.company ?? statusEntry?.company ?? null;
  const roleTitle =
    role?.title ?? statusEntry?.title ?? null;

  let html: string;
  if (type === "resume") {
    const parsedMd = parseResume(md);
    // Backfill name / contact if the markdown didn't carry a header.
    if (!parsedMd.name) parsedMd.name = FALLBACK_NAME;
    if (!parsedMd.contactLine) parsedMd.contactLine = FALLBACK_CONTACT;
    if (!parsedMd.roleTitle && roleTitle) parsedMd.roleTitle = roleTitle;
    html = renderResumeHtml(parsedMd);
  } else {
    const parsedMd = parseCoverLetter(md);
    const meta: CoverLetterMeta = {
      name: parsedMd.name ?? FALLBACK_NAME,
      roleTitle: parsedMd.roleTitle ?? roleTitle,
      contactLine: parsedMd.contactLine ?? FALLBACK_CONTACT,
      company,
    };
    html = renderCoverLetterHtml(parsedMd, meta);
  }

  // Output filename: same stem as the markdown, .pdf extension.
  const stem = mdFilename.replace(/\.md$/, "");
  const pdfFilename = `${stem}.pdf`;
  const pdfPath = path.join(dir, pdfFilename);

  try {
    await renderPdf(html, pdfPath);
  } catch (e) {
    return NextResponse.json(
      {
        error: "render_failed",
        message: (e as Error).message,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    status: "ok",
    pdf_filename: pdfFilename,
    pdf_url: `/api/applications/${slug}/file/${pdfFilename}`,
  });
}
