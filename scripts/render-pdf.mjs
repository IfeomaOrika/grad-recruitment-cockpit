#!/usr/bin/env node
/**
 * render-pdf.mjs
 *
 * Headless-Chromium HTML → PDF renderer for the JobHunt app.
 *
 * Usage:
 *   node render-pdf.mjs <html-input-path> <pdf-output-path>
 *
 *   <html-input-path>  Absolute path to the HTML file to render. Use "-" to
 *                      read HTML from stdin instead.
 *   <pdf-output-path>  Absolute path where the PDF will be written.
 *
 * The HTML file is expected to be a complete, self-contained document (its
 * own <style> block, fonts loaded inline or via system stack, no external
 * fetches required). The page is loaded via `page.setContent()` so no HTTP
 * server is involved.
 *
 * Page setup mirrors a print-friendly resume: A4, no headers/footers, the
 * caller's CSS @page rules drive margins.
 *
 * Stderr-only logging on failure; exits non-zero on any error.
 */

import { chromium } from "playwright";
import fs from "node:fs/promises";
import process from "node:process";

const NAV_TIMEOUT_MS = 15_000;
const RENDER_GRACE_MS = 250; // tiny grace so web fonts settle before the PDF snapshot

function fail(message) {
  process.stderr.write(JSON.stringify({ error: message }) + "\n");
  process.exit(1);
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const [, , inputPath, outputPath] = process.argv;
  if (!inputPath || !outputPath) {
    fail("Usage: render-pdf.mjs <html-input-path|-> <pdf-output-path>");
  }

  let html;
  try {
    if (inputPath === "-") {
      html = await readStdin();
    } else {
      html = await fs.readFile(inputPath, "utf8");
    }
  } catch (e) {
    fail(`Failed to read HTML input: ${e.message}`);
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.setContent(html, {
      waitUntil: "networkidle",
      timeout: NAV_TIMEOUT_MS,
    });

    // Tiny pause so any custom font face / layout shift has time to settle.
    await page.waitForTimeout(RENDER_GRACE_MS);

    await page.pdf({
      path: outputPath,
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true, // honor the @page rule in the CSS
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });

    await context.close();
  } catch (e) {
    fail(`PDF render failed: ${e.message}`);
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {
        // ignore
      }
    }
  }
}

main().catch((e) => fail(e.message));
