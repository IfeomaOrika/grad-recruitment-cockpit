#!/usr/bin/env node
/**
 * fetch-rendered.mjs
 *
 * Headless-Chromium fetcher for SPA / JS-rendered job postings that don't
 * survive a plain `fetch()` (Lever, Workable, Wellfound, Remote.com, etc.).
 *
 * Usage:
 *   node fetch-rendered.mjs <url>
 *
 * Output (stdout, on success):
 *   {
 *     "url": "<final URL after redirects>",
 *     "status": <http status>,
 *     "title": "<page title>",
 *     "text": "<body innerText with script/style/nav/header/footer stripped>",
 *     "html_length": <number>
 *   }
 *
 * Output (stderr, on failure):
 *   { "error": "<message>" }
 *   Process exits with code 1.
 *
 * Assumes Playwright + chromium are already installed in this directory.
 * See ~/JobHunt/scripts/README or the project memory for the install step.
 */

import { chromium } from "playwright";

const NAV_TIMEOUT_MS = 20_000;
const HYDRATION_GRACE_MS = 2_000;
const VIEWPORT = { width: 1280, height: 1800 };
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function fail(message) {
  process.stderr.write(JSON.stringify({ error: message }) + "\n");
  process.exit(1);
}

async function main() {
  const url = process.argv[2];
  if (!url || !/^https?:\/\//i.test(url)) {
    fail(`Usage: fetch-rendered.mjs <url> (got: ${url ?? "<missing>"})`);
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (e) {
    fail(`Failed to launch Chromium: ${e.message}`);
  }

  let context;
  let page;
  try {
    context = await browser.newContext({
      userAgent: USER_AGENT,
      viewport: VIEWPORT,
      locale: "en-US",
    });
    page = await context.newPage();

    let response;
    try {
      response = await page.goto(url, {
        waitUntil: "networkidle",
        timeout: NAV_TIMEOUT_MS,
      });
    } catch (e) {
      // networkidle can time out on long-polling pages; fall back to a
      // domcontentloaded navigation so we still try to extract whatever
      // rendered.
      try {
        response = await page.goto(url, {
          waitUntil: "domcontentloaded",
          timeout: NAV_TIMEOUT_MS,
        });
      } catch (e2) {
        await browser.close();
        fail(`Navigation failed: ${e2.message}`);
      }
    }

    // SPA hydration grace period.
    await page.waitForTimeout(HYDRATION_GRACE_MS);

    const status = response ? response.status() : 0;
    const finalUrl = page.url();
    const title = await page.title();

    // Strip script/style/nav/header/footer in-page, then read body.innerText.
    const { text, htmlLength } = await page.evaluate(() => {
      const STRIP_TAGS = ["script", "style", "noscript", "nav", "header", "footer", "svg"];
      for (const tag of STRIP_TAGS) {
        for (const el of Array.from(document.querySelectorAll(tag))) {
          el.remove();
        }
      }
      const body = document.body;
      const innerText = body ? body.innerText : "";
      const htmlLen = document.documentElement
        ? document.documentElement.outerHTML.length
        : 0;
      return { text: innerText, htmlLength: htmlLen };
    });

    const result = {
      url: finalUrl,
      status,
      title,
      text: (text || "").replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").trim(),
      html_length: htmlLength,
    };

    process.stdout.write(JSON.stringify(result));
    process.stdout.write("\n");
  } catch (e) {
    fail(`Render failed: ${e.message}`);
  } finally {
    try {
      if (browser) await browser.close();
    } catch {
      // ignore
    }
  }
}

main().catch((e) => fail(`Unhandled error: ${e?.message ?? String(e)}`));
