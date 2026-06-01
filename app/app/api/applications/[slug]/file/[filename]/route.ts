/**
 * GET /api/applications/<slug>/file/<filename>
 *
 * Serves binary + text files (typically PDFs and markdown) from the
 * `~/JobHunt/applications/<slug>/` folder. Strict path-validation guards
 * against traversal:
 *   - slug must match  ^[a-zA-Z0-9._-]+$
 *   - filename must match ^[a-zA-Z0-9._-]+\.(pdf|md|txt)$
 *
 * Optional `?download=1` flips Content-Disposition to `attachment` so the
 * browser triggers a download instead of opening inline.
 */

import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { APPLICATIONS_DIR } from "@/lib/paths";

export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-zA-Z0-9._-]+$/;
const FILENAME_RE = /^[a-zA-Z0-9._-]+\.(pdf|md|txt)$/;

const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string; filename: string }> },
) {
  const { slug, filename } = await ctx.params;

  if (!SLUG_RE.test(slug) || slug.includes("..")) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }
  if (!FILENAME_RE.test(filename) || filename.includes("..")) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const dir = path.join(APPLICATIONS_DIR, slug);
  const filePath = path.join(dir, filename);

  // Final safety: resolved path must live under the slug dir (defense in
  // depth — the regexes above already block .. and /).
  const resolved = path.resolve(filePath);
  const resolvedDir = path.resolve(dir);
  if (!resolved.startsWith(resolvedDir + path.sep)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  let data: Buffer;
  try {
    data = await fs.readFile(resolved);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";

  const download = req.nextUrl.searchParams.get("download");
  const disposition =
    download === "1" || download === "true"
      ? `attachment; filename="${filename}"`
      : `inline; filename="${filename}"`;

  // Wrap in a Blob so the body is a typed BodyInit and the Content-Length is
  // correct. (Streaming the file would be more memory-efficient but these
  // resumes are <500KB so an in-memory buffer is fine.)
  const blob = new Blob([new Uint8Array(data)], { type: contentType });

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(data.byteLength),
      "Content-Disposition": disposition,
      "Cache-Control": "no-store",
    },
  });
}
