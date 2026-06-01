import { NextResponse } from "next/server";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import fs from "node:fs/promises";
import { HUNT_ROOT } from "@/lib/paths";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const execAsync = promisify(exec);

export async function POST() {
  const script = path.join(HUNT_ROOT, "scripts", "daily-run.sh");
  try {
    await fs.access(script);
  } catch {
    return NextResponse.json(
      {
        error: "missing_script",
        message: `Daily-run script not found at ${script}.`,
      },
      { status: 404 },
    );
  }

  try {
    const { stdout, stderr } = await execAsync(`bash "${script}"`, {
      cwd: HUNT_ROOT,
      timeout: 5 * 60 * 1000,
      maxBuffer: 8 * 1024 * 1024,
    });
    return NextResponse.json({
      ok: true,
      stdout: stdout.slice(-4000),
      stderr: stderr.slice(-4000),
    });
  } catch (e) {
    const err = e as Error & { stdout?: string; stderr?: string; code?: number };
    return NextResponse.json(
      {
        error: "run_failed",
        message: err.message,
        stdout: (err.stdout ?? "").slice(-4000),
        stderr: (err.stderr ?? "").slice(-4000),
      },
      { status: 500 },
    );
  }
}
