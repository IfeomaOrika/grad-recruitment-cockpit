import { allRoles } from "@/lib/postings";
import { loadStatus } from "@/lib/status";
import { AllRolesTable } from "@/components/AllRolesTable";

export const dynamic = "force-dynamic";

export default async function AllPage() {
  const roles = await allRoles();
  const status = await loadStatus();

  // Build a flat row dataset combining role + status.
  const rows = roles.map((r) => {
    const s = status.roles[r.slug];
    return {
      slug: r.slug,
      title: r.title,
      company: r.company,
      apply_url: r.apply_url,
      date_sourced: r.date_sourced,
      comp: r.comp,
      location: r.location,
      flags: r.flags,
      pitch: r.pitch,
      // searchable body
      body: [
        r.pitch,
        r.match_notes,
        ...r.responsibilities,
        ...r.must_have,
        ...r.tech,
      ]
        .filter(Boolean)
        .join(" "),
      favorite: s?.favorite ?? false,
      applied: s?.applied ?? false,
      applied_at: s?.applied_at ?? null,
      outcome: s?.outcome ?? null,
    };
  });

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">All roles</h1>
      <AllRolesTable rows={rows} />
    </div>
  );
}
