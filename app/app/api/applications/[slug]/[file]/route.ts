import { NextResponse } from "next/server";
import { readApplicationFile } from "@/lib/claude";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ slug: string; file: string }> },
) {
  const { slug, file } = await ctx.params;
  // Only allow .md files in the slug folder, no path traversal.
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }
  if (!/^[a-zA-Z0-9._-]+\.md$/.test(file)) {
    return NextResponse.json({ error: "Invalid file name" }, { status: 400 });
  }
  const content = await readApplicationFile(slug, file);
  if (content === null) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ content });
}
