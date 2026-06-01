import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import {
  APPLICATIONS_DIR,
  HUNT_PROFILE,
  MASTER_RESUME,
  TAILOR_AGENT,
} from "./paths";
import type { ParsedRole, AdjacencyAnswer } from "./types";

const CLAUDE_BIN = "/opt/homebrew/bin/claude";
// Tailor passes against the full system prompt (hunt profile + master resume +
// tailor agent) routinely run 60-180s on Opus. Give comfortable headroom.
const CLI_TIMEOUT_MS = 240_000;
const CLI_MAX_BUFFER = 8 * 1024 * 1024;

/**
 * Promise wrapper around child_process.execFile that explicitly closes stdin
 * so the CLI doesn't hang waiting for piped input.
 */
function runClaudeCli(
  args: string[],
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      CLAUDE_BIN,
      args,
      {
        timeout: CLI_TIMEOUT_MS,
        maxBuffer: CLI_MAX_BUFFER,
      },
      (err, stdout, stderr) => {
        if (err) {
          // Attach stdout/stderr to the error so the caller can inspect.
          const e = err as NodeJS.ErrnoException & {
            stdout?: string;
            stderr?: string;
          };
          e.stdout = stdout ?? "";
          e.stderr = stderr ?? "";
          return reject(e);
        }
        resolve({ stdout: stdout ?? "", stderr: stderr ?? "" });
      },
    );
    // Close stdin immediately so the CLI proceeds without waiting on it.
    child.stdin?.end();
  });
}

let cachedSystemPrompt: string | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Build the static system prompt: hunt profile + master resume + tailor agent.
 * This block is the same across every generation in a session, so we cache the
 * concatenated string in-process to avoid re-reading files on every request.
 */
async function buildSystemPrompt(): Promise<string> {
  const now = Date.now();
  if (cachedSystemPrompt && now - cachedAt < CACHE_TTL_MS) {
    return cachedSystemPrompt;
  }

  const [profile, resume, tailorAgent] = await Promise.all([
    fs.readFile(HUNT_PROFILE, "utf8"),
    fs.readFile(MASTER_RESUME, "utf8"),
    fs.readFile(TAILOR_AGENT, "utf8"),
  ]);

  // Strip the YAML frontmatter from the tailor agent file — its `name`/
  // `description`/`tools` block is metadata for Claude Code's subagent
  // dispatcher, not instructions for the model.
  const tailorBody = tailorAgent.replace(/^---\n[\s\S]*?\n---\n/, "");

  const composed = [
    "# HUNT PROFILE (authoritative — applies to every generation)",
    "",
    profile,
    "",
    "---",
    "",
    "# MASTER RESUME (the candidate's ground-truth experience)",
    "",
    resume,
    "",
    "---",
    "",
    "# TAILOR AGENT INSTRUCTIONS (your role)",
    "",
    tailorBody,
    "",
    "---",
    "",
    "# OUTPUT CONTRACT",
    "",
    "You will receive a job description in the user message. Your output MUST be a single JSON object with exactly these keys:",
    "",
    "- `resume_markdown` (string): the full tailored resume in markdown.",
    "- `cover_letter_markdown` (string): the full tailored cover letter in markdown.",
    "- `adjacency_questions` (string[]): zero or more questions about experience that the master resume strongly implies but doesn't literally state. If you have none, return an empty array.",
    "",
    "Do not wrap the JSON in markdown code fences. Do not include any prose outside the JSON object. The first character of your response must be `{` and the last must be `}`.",
  ].join("\n");

  cachedSystemPrompt = composed;
  cachedAt = now;
  return composed;
}

export type GenerationResult = {
  resume_markdown: string;
  cover_letter_markdown: string;
  adjacency_questions: string[];
};

export type GenerationError =
  | { kind: "cli_unavailable"; reason: string }
  | { kind: "cli_failed"; reason: string; stderr_excerpt: string }
  | { kind: "parse_error"; message: string; raw: string };

function buildJDBlock(role: ParsedRole, liveJdText: string): string {
  const sections = [
    `## Role: ${role.title} — ${role.company}`,
    `Apply URL: ${role.apply_url}`,
    role.location ? `Location: ${role.location}` : null,
    role.comp ? `Comp: ${role.comp}` : null,
    role.posted ? `Posted: ${role.posted}` : null,
    role.board ? `Board: ${role.board}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    sections,
    "",
    "### Live job description (fetched at click-time — THIS is the authoritative JD; tailor against it)",
    "",
    liveJdText,
    role.match_notes
      ? `\n\n### Match notes (from researcher — context only, NOT a substitute for the live JD above)\n${role.match_notes}`
      : "",
  ].join("\n");
}

function buildUserMessage(
  role: ParsedRole,
  liveJdText: string,
  answers?: AdjacencyAnswer[],
): string {
  const parts = [
    "Generate a tailored resume and cover letter for this role. Output a single JSON object as specified in the system prompt.",
    "",
    "Tailor strictly against the live job description below. The researcher's parsed bullets in the daily digest can drift or hallucinate — the live JD is the only ground truth.",
    "",
    "## Job description",
    "",
    buildJDBlock(role, liveJdText),
  ];

  if (answers && answers.length > 0) {
    parts.push("");
    parts.push("## The candidate's answers to your adjacency questions");
    parts.push(
      "(Treat these answers as truth and weave them in honestly. Do not generate further adjacency questions — return an empty array for `adjacency_questions` this time.)",
    );
    parts.push("");
    for (const a of answers) {
      parts.push(`**Q:** ${a.question}`);
      parts.push(`**A:** ${a.answer}`);
      parts.push("");
    }
  }

  return parts.join("\n");
}

/**
 * Extract a single JSON object from raw model output. The system prompt asks
 * for unwrapped JSON, but be defensive: tolerate accidental code fences and
 * leading/trailing prose.
 */
function extractJson(raw: string): unknown {
  let s = raw.trim();
  // Strip leading ```json or ``` fence
  s = s.replace(/^```(?:json)?\s*\n?/i, "");
  s = s.replace(/\n?```\s*$/i, "");
  // Find first { and last }
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) {
    throw new Error("No JSON object found in model output");
  }
  return JSON.parse(s.slice(first, last + 1));
}

function validateResult(parsed: unknown): GenerationResult {
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Model output is not an object");
  }
  const obj = parsed as Record<string, unknown>;
  const resume = obj.resume_markdown;
  const cover = obj.cover_letter_markdown;
  const questions = obj.adjacency_questions;
  if (typeof resume !== "string" || typeof cover !== "string") {
    throw new Error("Missing resume_markdown or cover_letter_markdown");
  }
  let adjacency: string[] = [];
  if (Array.isArray(questions)) {
    adjacency = questions
      .filter((q): q is string => typeof q === "string")
      .map((q) => q.trim())
      .filter(Boolean);
  }
  return {
    resume_markdown: resume,
    cover_letter_markdown: cover,
    adjacency_questions: adjacency,
  };
}

type ExecError = Error & {
  code?: string | number;
  stderr?: string | Buffer;
  stdout?: string | Buffer;
  killed?: boolean;
};

/**
 * Invoke the local `claude` CLI as a subprocess. The CLI authenticates against
 * your Claude Code subscription, so no API key is needed. Model selection
 * is whatever the user has configured via `/model` in Claude Code.
 */
export async function generateTailor(
  role: ParsedRole,
  liveJdText: string,
  answers?: AdjacencyAnswer[],
): Promise<{ ok: true; data: GenerationResult } | { ok: false; error: GenerationError }> {
  let system: string;
  try {
    system = await buildSystemPrompt();
  } catch (e) {
    return {
      ok: false,
      error: {
        kind: "cli_failed",
        reason: `Failed to read prompt sources: ${(e as Error).message}`,
        stderr_excerpt: "",
      },
    };
  }

  const userMessage = buildUserMessage(role, liveJdText, answers);
  const prompt = `${system}\n\n---\n\n${userMessage}`;

  let stdout: string;
  let stderr: string;
  try {
    const result = await runClaudeCli([
      "-p",
      prompt,
      "--output-format",
      "text",
    ]);
    stdout = result.stdout;
    stderr = result.stderr;
  } catch (e) {
    const err = e as ExecError;
    const code = err.code;
    const stderrText =
      typeof err.stderr === "string"
        ? err.stderr
        : err.stderr?.toString() ?? "";
    if (code === "ENOENT") {
      return {
        ok: false,
        error: {
          kind: "cli_unavailable",
          reason: `claude CLI not found at ${CLAUDE_BIN}`,
        },
      };
    }
    return {
      ok: false,
      error: {
        kind: "cli_failed",
        reason: err.killed
          ? `claude CLI timed out after ${CLI_TIMEOUT_MS}ms`
          : `claude CLI exited with ${code ?? "error"}: ${err.message}`,
        stderr_excerpt: stderrText.slice(0, 500),
      },
    };
  }

  // Even on success, surface stderr to logs in case Claude Code emitted warnings.
  if (stderr) {
    console.warn(`claude CLI stderr: ${stderr.slice(0, 500)}`);
  }

  let parsed: unknown;
  try {
    parsed = extractJson(stdout);
  } catch (e) {
    return {
      ok: false,
      error: {
        kind: "parse_error",
        message: (e as Error).message,
        raw: stdout,
      },
    };
  }

  let validated: GenerationResult;
  try {
    validated = validateResult(parsed);
  } catch (e) {
    return {
      ok: false,
      error: {
        kind: "parse_error",
        message: (e as Error).message,
        raw: stdout,
      },
    };
  }

  return { ok: true, data: validated };
}

/**
 * Write resume + cover letter into the role's application folder, version-bumping
 * any existing files. Returns the updated version arrays.
 */
export async function writeGeneration(
  slug: string,
  role: ParsedRole,
  result: GenerationResult,
  liveJdText: string,
): Promise<{ resume_versions: string[]; cover_letter_versions: string[] }> {
  const dir = path.join(APPLICATIONS_DIR, slug);
  await fs.mkdir(dir, { recursive: true });

  // Write the live-fetched JD as the authoritative jd.md, and also keep a
  // dated audit copy at jd.live.md (the route handler also writes this on
  // every fetch — re-asserted here so the artifact is always in sync with
  // the generation we actually shipped).
  const jdHeader = `# JD — ${role.title} — ${role.company}\n\nFetched live from: ${role.apply_url}\nFetched at: ${new Date().toISOString()}\n\n---\n\n`;
  await fs.writeFile(path.join(dir, "jd.md"), jdHeader + liveJdText + "\n", "utf8");
  await fs.writeFile(
    path.join(dir, "jd.live.md"),
    jdHeader + liveJdText + "\n",
    "utf8",
  );

  const versionedWrite = async (
    baseName: "resume" | "cover-letter",
    body: string,
  ): Promise<string[]> => {
    const current = path.join(dir, `${baseName}.md`);
    let versions: string[] = [];
    try {
      const existing = await fs.readFile(current, "utf8");
      // Find next version number
      const entries = await fs.readdir(dir);
      const re = new RegExp(`^${baseName}\\.v(\\d+)\\.md$`);
      const taken = entries
        .map((f) => f.match(re)?.[1])
        .filter((n): n is string => Boolean(n))
        .map((n) => parseInt(n, 10));
      const next = (taken.length ? Math.max(...taken) : 0) + 1;
      const archived = `${baseName}.v${next}.md`;
      await fs.writeFile(path.join(dir, archived), existing, "utf8");
      versions = [`${baseName}.md`, ...entries.filter((e) => re.test(e)), archived];
    } catch {
      // No existing file — first version
      versions = [`${baseName}.md`];
    }
    await fs.writeFile(current, body, "utf8");
    // Dedupe + canonical order: current first, then versioned
    const unique = Array.from(new Set(versions));
    return unique;
  };

  const resume_versions = await versionedWrite("resume", result.resume_markdown);
  const cover_letter_versions = await versionedWrite(
    "cover-letter",
    result.cover_letter_markdown,
  );

  return { resume_versions, cover_letter_versions };
}

export async function readApplicationFile(
  slug: string,
  filename: string,
): Promise<string | null> {
  // Defensive — only allow files within the slug folder.
  if (filename.includes("/") || filename.includes("..")) return null;
  const file = path.join(APPLICATIONS_DIR, slug, filename);
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
}

export async function listApplicationFiles(slug: string): Promise<{
  resume_versions: string[];
  cover_letter_versions: string[];
}> {
  const dir = path.join(APPLICATIONS_DIR, slug);
  try {
    const entries = await fs.readdir(dir);
    const resume_versions = entries
      .filter((e) => e === "resume.md" || /^resume\.v\d+\.md$/.test(e))
      .sort((a, b) => {
        if (a === "resume.md") return -1;
        if (b === "resume.md") return 1;
        return a.localeCompare(b);
      });
    const cover_letter_versions = entries
      .filter(
        (e) => e === "cover-letter.md" || /^cover-letter\.v\d+\.md$/.test(e),
      )
      .sort((a, b) => {
        if (a === "cover-letter.md") return -1;
        if (b === "cover-letter.md") return 1;
        return a.localeCompare(b);
      });
    return { resume_versions, cover_letter_versions };
  } catch {
    return { resume_versions: [], cover_letter_versions: [] };
  }
}
