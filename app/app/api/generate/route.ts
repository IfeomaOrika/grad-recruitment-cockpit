import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { findRoleBySlug } from "@/lib/postings";
import {
  generateTailor,
  writeGeneration,
  type GenerationError,
} from "@/lib/claude";
import { fetchLiveJd } from "@/lib/fetchJd";
import { loadStatus, saveStatus, emptyRoleStatus } from "@/lib/status";
import { APPLICATIONS_DIR } from "@/lib/paths";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({
  slug: z.string().min(1),
  answers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .optional(),
});

function errorResponse(error: GenerationError) {
  if (error.kind === "cli_unavailable") {
    return NextResponse.json(
      {
        error: "cli_unavailable",
        reason: error.reason,
      },
      { status: 500 },
    );
  }
  if (error.kind === "cli_failed") {
    return NextResponse.json(
      {
        error: "cli_failed",
        reason: error.reason,
        stderr_excerpt: error.stderr_excerpt,
      },
      { status: 500 },
    );
  }
  // parse_error
  return NextResponse.json(
    {
      error: "parse_error",
      message: `Claude's response wasn't valid JSON: ${error.message}`,
      raw: error.raw.slice(0, 4000),
    },
    { status: 502 },
  );
}

async function readCachedJd(slug: string): Promise<string | null> {
  try {
    const cached = await fs.readFile(
      path.join(APPLICATIONS_DIR, slug, "jd.md"),
      "utf8",
    );
    return cached;
  } catch {
    return null;
  }
}

async function writeLiveJdAudit(slug: string, jdText: string, applyUrl: string) {
  const dir = path.join(APPLICATIONS_DIR, slug);
  await fs.mkdir(dir, { recursive: true });
  const header = `# Live JD — fetched at ${new Date().toISOString()}\nSource: ${applyUrl}\n\n---\n\n`;
  await fs.writeFile(path.join(dir, "jd.live.md"), header + jdText + "\n", "utf8");
  // Overwrite jd.md too so the canonical artifact reflects what we actually tailored against.
  await fs.writeFile(path.join(dir, "jd.md"), header + jdText + "\n", "utf8");
}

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

  const { slug, answers } = parsed.data;

  // Resolve role: prefer the parsed digest (it has all the structured fields),
  // fall back to status.json if the digest entry has rolled off.
  const role = await findRoleBySlug(slug);
  if (!role) {
    return NextResponse.json(
      { error: `No role found for slug ${slug}` },
      { status: 404 },
    );
  }

  if (!role.apply_url) {
    return NextResponse.json(
      {
        error: "stale_jd",
        reason: "No apply_url on file for this role.",
        last_known_jd_excerpt: role.raw_markdown.slice(0, 200),
      },
      { status: 410 },
    );
  }

  // 1. Live re-fetch.
  const cachedJd = await readCachedJd(slug);
  const fetchResult = await fetchLiveJd(role.apply_url, cachedJd);

  if (!fetchResult.ok && fetchResult.kind === "stale_jd") {
    return NextResponse.json(
      {
        error: "stale_jd",
        reason: fetchResult.reason,
        last_known_jd_excerpt: (cachedJd ?? role.raw_markdown).slice(0, 200),
      },
      { status: 410 },
    );
  }
  if (!fetchResult.ok && fetchResult.kind === "fetch_failed") {
    return NextResponse.json(
      {
        error: "fetch_failed",
        reason: fetchResult.reason,
        status: fetchResult.status,
      },
      { status: 500 },
    );
  }

  // From here on, fetchResult.ok === true.
  const liveJdText = fetchResult.jdText;
  const jdUsed:
    | "live-matched-cache"
    | "live-changed-from-cache"
    | "live"
    | "live-rendered" =
    fetchResult.source === "rendered"
      ? "live-rendered"
      : fetchResult.changedFromCache === null
        ? "live"
        : fetchResult.changedFromCache
          ? "live-changed-from-cache"
          : "live-matched-cache";

  // 2. Persist the live JD as an audit artifact BEFORE calling the model so
  // even if generation fails we have a record of what the page looked like.
  try {
    await writeLiveJdAudit(slug, liveJdText, role.apply_url);
  } catch (e) {
    // Non-fatal — log via the response if it bubbles up, but don't block.
    console.warn(`writeLiveJdAudit failed for ${slug}: ${(e as Error).message}`);
  }

  // 3. Tailor against the FRESH JD body.
  const result = await generateTailor(role, liveJdText, answers);
  if (!result.ok) return errorResponse(result.error);

  // If the model returned adjacency questions and we don't have answers yet,
  // pause and let the frontend collect answers.
  if (
    result.data.adjacency_questions.length > 0 &&
    (!answers || answers.length === 0)
  ) {
    return NextResponse.json({
      status: "needs_answers",
      needs_answers: true,
      adjacency_questions: result.data.adjacency_questions,
      jd_used: jdUsed,
      preview: {
        // Return a draft preview so the user has context for the questions.
        // The preview is the model's first-pass output before answers; the
        // final write happens on the second call.
        resume_markdown: result.data.resume_markdown,
        cover_letter_markdown: result.data.cover_letter_markdown,
      },
    });
  }

  // Persist files (writeGeneration also re-asserts jd.md/jd.live.md from the
  // live text we tailored against).
  const versions = await writeGeneration(slug, role, result.data, liveJdText);

  // Update status.json with version arrays.
  const status = await loadStatus();
  if (!status.roles[slug]) {
    status.roles[slug] = emptyRoleStatus(role);
  }
  status.roles[slug].resume_versions = versions.resume_versions;
  status.roles[slug].cover_letter_versions = versions.cover_letter_versions;
  await saveStatus(status);

  return NextResponse.json({
    status: "ok",
    slug,
    jd_used: jdUsed,
    adjacency_questions: [],
    resume_versions: versions.resume_versions,
    cover_letter_versions: versions.cover_letter_versions,
    resume_markdown: result.data.resume_markdown,
    cover_letter_markdown: result.data.cover_letter_markdown,
  });
}
