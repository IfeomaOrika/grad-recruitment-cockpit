/**
 * Central configuration for the cockpit.
 *
 * Everything that used to be hardcoded (the `claude` binary location, the
 * daily-run time label) lives here, resolved from environment variables with
 * sensible cross-machine defaults. Nothing in the app should hardcode a macOS
 * path again — import from this module instead.
 *
 * Override any value by setting the matching environment variable before you
 * start the app (e.g. in `app/.env.local`):
 *   JOBHUNT_CLAUDE_BIN=/custom/path/to/claude
 *   JOBHUNT_DIGEST_TIME_LABEL="08:00 WAT"
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Resolve the `claude` CLI binary.
 *
 * Order of preference:
 *   1. The JOBHUNT_CLAUDE_BIN environment variable, if set.
 *   2. The first of a few well-known install locations that actually exists.
 *   3. The bare string "claude", which lets the OS resolve it from PATH.
 *
 * The old code hardcoded "/opt/homebrew/bin/claude", which only exists on an
 * Apple-Silicon Homebrew install. This resolver works on Intel Macs, Linux,
 * and non-standard installs too.
 */
function resolveClaudeBin(): string {
  const fromEnv = process.env.JOBHUNT_CLAUDE_BIN?.trim();
  if (fromEnv) return fromEnv;

  const home = os.homedir();
  const candidates = [
    "/opt/homebrew/bin/claude", // Apple Silicon Homebrew
    "/usr/local/bin/claude", // Intel Homebrew / manual
    path.join(home, ".claude", "local", "claude"), // Claude Code local install
    path.join(home, ".local", "bin", "claude"), // pip/npm user install
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore and keep looking
    }
  }

  // Fall back to PATH resolution. execFile with a bare name searches PATH.
  return "claude";
}

export const CLAUDE_BIN = resolveClaudeBin();

/**
 * Human-readable label for when the scheduled daily run fires. Display only —
 * it does not control scheduling (that lives in your launchd/cron entry). Shown
 * on the empty-state of the Today screen.
 */
export const DIGEST_TIME_LABEL =
  process.env.JOBHUNT_DIGEST_TIME_LABEL?.trim() || "07:00 WAT";

/**
 * How long to let a single `claude` generation run before giving up. Tailor
 * passes on Opus routinely run 60-180s; keep comfortable headroom.
 */
export const CLI_TIMEOUT_MS = Number(
  process.env.JOBHUNT_CLI_TIMEOUT_MS || 240_000,
);
