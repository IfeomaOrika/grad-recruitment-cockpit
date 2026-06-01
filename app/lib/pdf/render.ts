/**
 * PDF render entrypoint.
 *
 * The Next.js app intentionally does NOT depend on Playwright directly —
 * Playwright + the Chromium binary live in `~/JobHunt/scripts/node_modules`
 * and are invoked via a small Node script (`render-pdf.mjs`). Keeping the
 * binary out of `app/node_modules` saves ~150MB and avoids bundling concerns
 * inside Next.js server output.
 *
 * The script reads HTML from a temp file (avoids stdin / argv length limits
 * for the multi-KB resume HTML) and writes the PDF to the path we hand it.
 */

import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const SCRIPT_PATH = path.resolve(
  process.cwd(),
  "..",
  "scripts",
  "render-pdf.mjs",
);

const RENDER_TIMEOUT_MS = 30_000;

type ExecResult = { stdout: string; stderr: string };
type ExecError = Error & {
  code?: string | number;
  stderr?: string | Buffer;
  stdout?: string | Buffer;
  killed?: boolean;
};

function runScript(args: string[]): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "node",
      [SCRIPT_PATH, ...args],
      {
        timeout: RENDER_TIMEOUT_MS,
        maxBuffer: 8 * 1024 * 1024,
      },
      (err, stdout, stderr) => {
        if (err) {
          const e = err as ExecError;
          e.stdout = stdout ?? "";
          e.stderr = stderr ?? "";
          return reject(e);
        }
        resolve({ stdout: stdout ?? "", stderr: stderr ?? "" });
      },
    );
    // Close stdin so the script doesn't hang waiting for piped input.
    child.stdin?.end();
  });
}

/**
 * Render `html` to a PDF at `outputPath`. The output dir is created if
 * missing. Throws on any render failure (caller decides how to surface to
 * the user).
 */
export async function renderPdf(
  html: string,
  outputPath: string,
): Promise<void> {
  // Ensure the output directory exists — Playwright's page.pdf() requires it.
  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  // Write the HTML to a temp file. setContent doesn't need it on disk, but
  // passing multi-KB HTML via argv hits OS limits (ARG_MAX) and stdin piping
  // requires more wiring on the script side. A tmp file is the simplest
  // contract and matches the script's first-arg interface.
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "jobhunt-pdf-"));
  const tmpHtml = path.join(tmpDir, `${randomUUID()}.html`);

  try {
    await fs.writeFile(tmpHtml, html, "utf8");
    try {
      await runScript([tmpHtml, outputPath]);
    } catch (e) {
      const err = e as ExecError;
      const stderrText =
        typeof err.stderr === "string"
          ? err.stderr
          : err.stderr?.toString() ?? "";
      const message = err.killed
        ? `PDF render timed out after ${RENDER_TIMEOUT_MS}ms`
        : `PDF render failed (exit ${err.code ?? "?"}): ${stderrText.slice(0, 500) || err.message}`;
      throw new Error(message);
    }
  } finally {
    // Cleanup tmp html.
    try {
      await fs.rm(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}
