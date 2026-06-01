/**
 * Live JD fetcher.
 *
 * Server-side fetch of an apply URL with deadness detection and a lightweight
 * HTML→text extraction. Used by /api/generate to verify the JD content right
 * before tailoring, so we never tailor against a stale digest snippet.
 *
 * Plain `fetch()` is tried first. If the response is too short (<600 body
 * chars after extraction) OR the HTML looks like an empty SPA shell, we shell
 * out to ~/JobHunt/scripts/fetch-rendered.mjs (headless Chromium) and parse
 * its JSON output. The rendered fetch is cached in-memory per-process for 5
 * minutes so a generate round-trip won't render the same URL twice.
 */

import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const FETCH_TIMEOUT_MS = 10_000;
const RENDERED_FETCH_TIMEOUT_MS = 25_000;
const MIN_BODY_CHARS = 400;
// Plain-fetch body length below this threshold (or any SPA-shell match)
// triggers the headless-render fallback.
const PLAIN_FETCH_FALLBACK_THRESHOLD = 600;
const RENDERED_CACHE_TTL_MS = 5 * 60 * 1000;

// HTML markers that indicate an SPA shell rendered nothing meaningful before
// we got the response (so we should fall back to a headless render).
//
// Each pattern catches a framework root div that contains either nothing,
// only a <style>, or only a loader/spinner div — but no real role content.
const SPA_SHELL_MARKERS: RegExp[] = [
  // Empty roots.
  /<div\s+id=["']__next["'][^>]*>\s*<\/div>/i,
  /<div\s+id=["']root["'][^>]*>\s*<\/div>/i,
  /<div\s+id=["']app["'][^>]*>\s*<\/div>/i,
  // Root with only style/loader children — common Workable, Lever, Wellfound
  // shell pattern. A real role page has many <p>/<li>/<h*> tags inside.
  /<div\s+id=["']__next["'][^>]*>\s*(?:<style[^>]*>[\s\S]*?<\/style>\s*)+<\/div>/i,
  /<div\s+id=["']app["'][^>]*>\s*(?:<style[^>]*>[\s\S]*?<\/style>\s*)+(?:<div[^>]*class=["'][^"']*loader[^"']*["'][^>]*>[\s\S]*?<\/div>\s*)?<\/div>/i,
  /<div\s+id=["']root["'][^>]*>\s*(?:<style[^>]*>[\s\S]*?<\/style>\s*)+<\/div>/i,
];

const FETCH_RENDERED_SCRIPT = path.join(
  os.homedir(),
  "JobHunt",
  "scripts",
  "fetch-rendered.mjs",
);

type RenderedFetchPayload = {
  url: string;
  status: number;
  title: string;
  text: string;
  html_length: number;
};

type RenderedCacheEntry = {
  at: number;
  result: RenderedFetchPayload | { error: string };
};

const renderedCache = new Map<string, RenderedCacheEntry>();

// Case-insensitive substring markers that indicate a posting is no longer live.
const DEADNESS_MARKERS = [
  "no longer accepting",
  "position has been filled",
  "this job is closed",
  "this position is closed",
  "page not found",
  "job not found",
  "404 not found",
  "no longer available",
  "this posting is no longer",
  "we are no longer accepting applications",
  "this role has been closed",
];

// URL path fragments that suggest a single-role detail page (vs. a generic
// listings index). If the final URL after redirects has none of these AND
// looks like a bare /careers or /jobs index, we treat it as dead.
const DETAIL_PATH_HINTS = [
  "/jobs/",
  "/openings/",
  "/o/",
  "/careers/",
  "/career/",
  "/positions/",
  "/listings/",
  "/job/",
  "/posting/",
  "/postings/",
  "/p/",
];

// Index-like terminal paths that mean "we got bounced to a listings page".
const INDEX_TERMINAL_PATHS = [
  "/careers",
  "/career",
  "/jobs",
  "/openings",
  "/positions",
  "/listings",
  "/career/jobs",
];

export type FetchSource = "plain" | "rendered";

export type FetchJdResult =
  | {
      ok: true;
      jdText: string;
      finalUrl: string;
      changedFromCache: boolean | null; // null when no cache was provided
      source: FetchSource;
    }
  | {
      ok: false;
      kind: "stale_jd";
      reason: string;
      status?: number;
      finalUrl?: string;
    }
  | {
      ok: false;
      kind: "fetch_failed";
      reason: string;
      status?: number;
    };

/**
 * Heuristic: does `finalUrl`'s path look like a single-role detail page,
 * given the original URL we tried to fetch?
 */
function looksLikeDetailPage(originalUrl: string, finalUrl: string): boolean {
  let originalPath = "";
  let finalPath = "";
  try {
    originalPath = new URL(originalUrl).pathname;
    finalPath = new URL(finalUrl).pathname;
  } catch {
    // If we can't parse, be permissive — the other checks (length, deadness)
    // will catch a truly broken page.
    return true;
  }

  // If the final path matches the original closely, it's still a detail page.
  if (finalPath === originalPath) return true;

  const finalLower = finalPath.toLowerCase().replace(/\/$/, "");

  // Bare listings/index terminal: /careers, /jobs, etc. with no ID after.
  if (INDEX_TERMINAL_PATHS.includes(finalLower)) return false;

  // Has a detail-style fragment somewhere in the path.
  for (const hint of DETAIL_PATH_HINTS) {
    if (finalLower.includes(hint)) {
      // And there must be SOMETHING after the hint (the role ID/slug).
      const idx = finalLower.indexOf(hint);
      const after = finalLower.slice(idx + hint.length);
      if (after.length >= 2) return true;
    }
  }

  // Otherwise, if the path is meaningfully deep (>= 3 segments) and not a
  // known index terminal, give it the benefit of the doubt.
  const segs = finalPath.split("/").filter(Boolean);
  if (segs.length >= 3) return true;

  return false;
}

/**
 * Strip script/style/nav/header/footer blocks, then convert remaining HTML
 * to plain text. Tries known job-board content selectors first (Greenhouse,
 * Lever, Ashby, Remote.com, Moniepoint, etc.) and falls back to the full body.
 */
export function extractJdText(html: string): string {
  // 1. Strip blocks we never want.
  const stripped = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header\b[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, " ")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  // 2. Try to isolate a content container.
  const containerPatterns: RegExp[] = [
    /<div[^>]*id=["']content["'][^>]*>([\s\S]*?)<\/div>\s*(?:<\/main>|<\/body>|<footer|$)/i,
    /<main\b[^>]*>([\s\S]*?)<\/main>/i,
    /<div[^>]*id=["']app_body["'][^>]*>([\s\S]*?)<\/div>/i,
    /<div[^>]*class=["'][^"']*\bposting\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<\/div>/i,
    /<section[^>]*data-testid=["'][^"']*job[^"']*["'][^>]*>([\s\S]*?)<\/section>/i,
    /<div[^>]*data-testid=["'][^"']*job[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
    /<article\b[^>]*>([\s\S]*?)<\/article>/i,
  ];

  let body = stripped;
  for (const re of containerPatterns) {
    const m = stripped.match(re);
    if (m && m[1] && m[1].length >= MIN_BODY_CHARS) {
      body = m[1];
      break;
    }
  }

  // 3. Convert remaining HTML to text.
  const text = body
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&[a-z0-9#]+;/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

function containsDeadnessMarker(text: string): string | null {
  const lower = text.toLowerCase();
  for (const m of DEADNESS_MARKERS) {
    if (lower.includes(m)) return m;
  }
  return null;
}

/**
 * Does the raw HTML look like an empty SPA shell (the framework root div is
 * present but has no rendered children)?  If so, the plain `fetch` got the
 * skeleton without the JS-hydrated content and we should headless-render.
 */
function looksLikeSpaShell(html: string): boolean {
  for (const re of SPA_SHELL_MARKERS) {
    if (re.test(html)) return true;
  }
  return false;
}

/**
 * Shell out to ~/JobHunt/scripts/fetch-rendered.mjs and parse its stdout JSON.
 * Cached per-URL for 5 minutes so a generate round-trip can't trigger the
 * heavy render twice.
 */
function fetchRendered(
  url: string,
): Promise<RenderedFetchPayload | { error: string }> {
  const cached = renderedCache.get(url);
  if (cached && Date.now() - cached.at < RENDERED_CACHE_TTL_MS) {
    return Promise.resolve(cached.result);
  }

  return new Promise((resolve) => {
    execFile(
      process.execPath, // node binary the app is running under
      [FETCH_RENDERED_SCRIPT, url],
      {
        timeout: RENDERED_FETCH_TIMEOUT_MS,
        // The script can emit ~1MB of body text on long postings.
        maxBuffer: 8 * 1024 * 1024,
      },
      (err, stdout, stderr) => {
        if (err) {
          // execFile populates `stdout`/`stderr` even on non-zero exit; try to
          // pull the error JSON the script writes to stderr.
          let message = (err as Error).message || "rendered fetch failed";
          if (stderr) {
            try {
              const parsed = JSON.parse(String(stderr).trim()) as { error?: string };
              if (parsed && typeof parsed.error === "string") {
                message = parsed.error;
              }
            } catch {
              // fall through with execFile's message
            }
          }
          const result = { error: message };
          renderedCache.set(url, { at: Date.now(), result });
          resolve(result);
          return;
        }
        try {
          const parsed = JSON.parse(String(stdout).trim()) as RenderedFetchPayload;
          renderedCache.set(url, { at: Date.now(), result: parsed });
          resolve(parsed);
        } catch (e) {
          const result = {
            error: `Could not parse fetch-rendered.mjs output: ${(e as Error).message}`,
          };
          renderedCache.set(url, { at: Date.now(), result });
          resolve(result);
        }
      },
    );
  });
}

/**
 * Fetch and verify a JD URL. Returns a discriminated result the caller can
 * map directly onto HTTP status codes (410 stale_jd / 500 fetch_failed / 200).
 */
export async function fetchLiveJd(
  applyUrl: string,
  cachedJdBody?: string | null,
): Promise<FetchJdResult> {
  if (!applyUrl || !/^https?:\/\//i.test(applyUrl)) {
    return {
      ok: false,
      kind: "fetch_failed",
      reason: `apply_url is not a valid http(s) URL: ${applyUrl}`,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(applyUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
  } catch (e) {
    clearTimeout(timer);
    const msg = (e as Error).message || String(e);
    const isAbort = (e as Error).name === "AbortError";
    return {
      ok: false,
      kind: "fetch_failed",
      reason: isAbort
        ? `Request timed out after ${FETCH_TIMEOUT_MS}ms`
        : `Network error: ${msg}`,
    };
  }
  clearTimeout(timer);

  const finalUrl = res.url || applyUrl;

  if (res.status === 404 || res.status === 410) {
    return {
      ok: false,
      kind: "stale_jd",
      reason: `Apply URL returned HTTP ${res.status}`,
      status: res.status,
      finalUrl,
    };
  }
  if (!res.ok) {
    // 5xx, 403, etc. — treat as a transient fetch failure, not a dead posting.
    return {
      ok: false,
      kind: "fetch_failed",
      reason: `Apply URL returned HTTP ${res.status}`,
      status: res.status,
    };
  }

  let html: string;
  try {
    html = await res.text();
  } catch (e) {
    return {
      ok: false,
      kind: "fetch_failed",
      reason: `Failed to read response body: ${(e as Error).message}`,
    };
  }

  // Did we get bounced to a listings index (no role ID)?
  // Note: SPA boards (Lever, Workable, etc.) often serve a shell with the
  // original URL still in the address bar — `looksLikeDetailPage` will say
  // yes, and the SPA-shell / undersized-body checks below will trigger the
  // rendered fallback.
  if (!looksLikeDetailPage(applyUrl, finalUrl)) {
    return {
      ok: false,
      kind: "stale_jd",
      reason: `Apply URL redirected to a generic listings page (${finalUrl}); the original posting appears to be gone.`,
      status: res.status,
      finalUrl,
    };
  }

  const plainText = extractJdText(html);
  const isUndersized = plainText.length < PLAIN_FETCH_FALLBACK_THRESHOLD;
  const isSpaShell = looksLikeSpaShell(html);

  if (!isUndersized && !isSpaShell) {
    // Plain fetch succeeded — apply the standard checks.
    if (plainText.length < MIN_BODY_CHARS) {
      return {
        ok: false,
        kind: "stale_jd",
        reason: `Live page body was only ${plainText.length} chars after extraction (min ${MIN_BODY_CHARS}); likely an empty/closed posting shell.`,
        status: res.status,
        finalUrl,
      };
    }
    const deadMarker = containsDeadnessMarker(plainText);
    if (deadMarker) {
      return {
        ok: false,
        kind: "stale_jd",
        reason: `Live page contains deadness marker: "${deadMarker}"`,
        status: res.status,
        finalUrl,
      };
    }
    const changedFromCache =
      typeof cachedJdBody === "string" && cachedJdBody.length > 0
        ? !cachedTextRoughlyMatches(cachedJdBody, plainText)
        : null;
    return {
      ok: true,
      jdText: plainText,
      finalUrl,
      changedFromCache,
      source: "plain",
    };
  }

  // Plain fetch returned a shell or too-little content — try the headless
  // rendered fetcher.
  const rendered = await fetchRendered(applyUrl);
  if ("error" in rendered) {
    return {
      ok: false,
      kind: "fetch_failed",
      reason: `Plain fetch was a ${isSpaShell ? "SPA shell" : `${plainText.length}-char stub`} and rendered-fetch fallback failed: ${rendered.error}`,
      status: res.status,
    };
  }

  const renderedFinalUrl = rendered.url || finalUrl;

  // Re-validate the rendered result the same way we'd validate a plain fetch.
  if (!looksLikeDetailPage(applyUrl, renderedFinalUrl)) {
    return {
      ok: false,
      kind: "stale_jd",
      reason: `Rendered fetch landed on a generic listings page (${renderedFinalUrl}); the original posting appears to be gone.`,
      status: rendered.status || res.status,
      finalUrl: renderedFinalUrl,
    };
  }

  const renderedText = (rendered.text || "").trim();
  if (renderedText.length < MIN_BODY_CHARS) {
    return {
      ok: false,
      kind: "stale_jd",
      reason: `Rendered page body was only ${renderedText.length} chars (min ${MIN_BODY_CHARS}); likely an empty/closed posting shell.`,
      status: rendered.status || res.status,
      finalUrl: renderedFinalUrl,
    };
  }

  const renderedDeadMarker = containsDeadnessMarker(renderedText);
  if (renderedDeadMarker) {
    return {
      ok: false,
      kind: "stale_jd",
      reason: `Rendered page contains deadness marker: "${renderedDeadMarker}"`,
      status: rendered.status || res.status,
      finalUrl: renderedFinalUrl,
    };
  }

  const renderedChangedFromCache =
    typeof cachedJdBody === "string" && cachedJdBody.length > 0
      ? !cachedTextRoughlyMatches(cachedJdBody, renderedText)
      : null;

  return {
    ok: true,
    jdText: renderedText,
    finalUrl: renderedFinalUrl,
    changedFromCache: renderedChangedFromCache,
    source: "rendered",
  };
}

/**
 * Cheap "did the JD change meaningfully" check. Compares whitespace-collapsed
 * lowercase strings, ignoring tiny edits. Used only for the trust-chip label.
 */
function cachedTextRoughlyMatches(a: string, b: string): boolean {
  const norm = (s: string) =>
    s.toLowerCase().replace(/\s+/g, " ").replace(/[^a-z0-9 ]+/g, "").trim();
  const na = norm(a);
  const nb = norm(b);
  if (na.length === 0 || nb.length === 0) return false;
  // If one is a near-substring of the other, call it a match.
  if (na.includes(nb) || nb.includes(na)) return true;
  // Otherwise, compare a 200-char fingerprint from the middle.
  const mid = (s: string) => {
    const start = Math.max(0, Math.floor(s.length / 2) - 100);
    return s.slice(start, start + 200);
  };
  return mid(na) === mid(nb);
}
