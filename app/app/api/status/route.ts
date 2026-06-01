import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadStatus, patchRoleStatus } from "@/lib/status";
import { findRoleBySlug } from "@/lib/postings";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await loadStatus();
  return NextResponse.json(status);
}

const PatchBody = z.object({
  slug: z.string().min(1),
  favorite: z.boolean().optional(),
  applied: z.boolean().optional(),
  outcome: z
    .enum(["interview", "offer", "rejected", "ghosted", "withdrew"])
    .nullable()
    .optional(),
  notes: z.string().optional(),
});

export async function PATCH(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = PatchBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid body", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { slug, ...patch } = parsed.data;

  const role = await findRoleBySlug(slug);
  // role may be null if the digest is rotated away — that's OK if there's
  // already a status record. Still pass the role for first-time writes.
  try {
    const updated = await patchRoleStatus(slug, role, patch);
    return NextResponse.json({ ok: true, status: updated });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 400 },
    );
  }
}
