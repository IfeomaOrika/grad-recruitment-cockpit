import { notFound } from "next/navigation";
import { findRoleBySlug } from "@/lib/postings";
import { loadStatus } from "@/lib/status";
import { listApplicationFiles, readApplicationFile } from "@/lib/claude";
import { RoleDetail } from "@/components/RoleDetail";

export const dynamic = "force-dynamic";

export default async function RolePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const role = await findRoleBySlug(slug);
  if (!role) return notFound();

  const status = await loadStatus();
  const files = await listApplicationFiles(slug);

  // Read default versions for initial display.
  const [resume, coverLetter] = await Promise.all([
    files.resume_versions[0]
      ? readApplicationFile(slug, files.resume_versions[0])
      : Promise.resolve(null),
    files.cover_letter_versions[0]
      ? readApplicationFile(slug, files.cover_letter_versions[0])
      : Promise.resolve(null),
  ]);

  return (
    <RoleDetail
      role={role}
      initialStatus={status.roles[slug] ?? null}
      versions={files}
      initialResume={resume}
      initialCoverLetter={coverLetter}
    />
  );
}
