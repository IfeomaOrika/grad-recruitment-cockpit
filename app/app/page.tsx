import { todayDigest } from "@/lib/postings";
import { loadStatus } from "@/lib/status";
import { DIGEST_TIME_LABEL } from "@/lib/config";
import { RoleCard } from "@/components/RoleCard";
import { RunNowButton } from "@/components/RunNowButton";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const { date, roles, exists } = await todayDigest();
  const status = await loadStatus();

  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Today &middot; {date}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {exists
              ? `${roles.length} role${roles.length === 1 ? "" : "s"} surfaced.`
              : "No digest yet."}
          </p>
        </div>
      </div>

      {!exists ? (
        <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-10 text-center">
          <p className="text-zinc-700">No digest for {date} yet.</p>
          <p className="mt-1 text-sm text-zinc-500">
            The daily run fires at {DIGEST_TIME_LABEL}.
          </p>
          <div className="mt-4">
            <RunNowButton />
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((role) => (
            <RoleCard
              key={role.slug}
              role={role}
              initialStatus={status.roles[role.slug] ?? null}
            />
          ))}
        </div>
      )}
    </div>
  );
}
