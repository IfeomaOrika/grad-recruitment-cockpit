"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Chip, flagTone } from "./Chip";
import { GenerateButton } from "./GenerateButton";
import type { ParsedRole, RoleStatus } from "@/lib/types";

type Props = {
  role: ParsedRole;
  initialStatus: RoleStatus | null;
};

export function RoleCard({ role, initialStatus }: Props) {
  const [status, setStatus] = useState<Partial<RoleStatus>>({
    favorite: initialStatus?.favorite ?? false,
    applied: initialStatus?.applied ?? false,
    applied_at: initialStatus?.applied_at ?? null,
    notes: initialStatus?.notes ?? "",
    resume_versions: initialStatus?.resume_versions ?? [],
  });
  const [showNotes, setShowNotes] = useState(false);
  const [showJD, setShowJD] = useState(false);
  const [, startTransition] = useTransition();
  const [savingNotes, setSavingNotes] = useState(false);

  const patch = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/status", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: role.slug, ...body }),
    });
    if (!res.ok) throw new Error(`Status patch failed: ${res.status}`);
    const data = (await res.json()) as { status: RoleStatus };
    return data.status;
  };

  const toggleFavorite = () => {
    const next = !status.favorite;
    startTransition(async () => {
      try {
        const updated = await patch({ favorite: next });
        setStatus((s) => ({ ...s, ...updated }));
      } catch (e) {
        console.error(e);
      }
    });
  };

  const toggleApplied = () => {
    const next = !status.applied;
    startTransition(async () => {
      try {
        const updated = await patch({ applied: next });
        setStatus((s) => ({ ...s, ...updated }));
      } catch (e) {
        console.error(e);
      }
    });
  };

  const saveNotes = async (value: string) => {
    setSavingNotes(true);
    try {
      const updated = await patch({ notes: value });
      setStatus((s) => ({ ...s, ...updated }));
    } catch (e) {
      console.error(e);
    } finally {
      setSavingNotes(false);
    }
  };

  const topResp = role.responsibilities.slice(0, 3);
  const restResp = role.responsibilities.length - topResp.length;

  return (
    <article className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold leading-tight">
            <a
              href={role.apply_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-900 hover:text-blue-700 hover:underline"
            >
              {role.title}
            </a>
          </h3>
          <p className="mt-0.5 text-sm text-zinc-600">{role.company}</p>
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {role.comp && <Chip tone="neutral">{role.comp}</Chip>}
            {role.location && (
              <Chip tone="neutral" >
                {role.location.length > 60
                  ? role.location.slice(0, 60) + "…"
                  : role.location}
              </Chip>
            )}
            {role.flags.map((f) => (
              <Chip key={f} tone={flagTone(f)}>
                {f}
              </Chip>
            ))}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={toggleFavorite}
            aria-label={status.favorite ? "Unfavorite" : "Favorite"}
            title={status.favorite ? "Unfavorite" : "Favorite"}
            className={`h-8 w-8 rounded text-lg transition ${
              status.favorite
                ? "bg-amber-100 text-amber-600"
                : "text-zinc-400 hover:bg-zinc-100"
            }`}
          >
            ★
          </button>
          <button
            onClick={toggleApplied}
            aria-label={status.applied ? "Mark as not applied" : "Mark as applied"}
            title={status.applied ? "Applied" : "Mark applied"}
            className={`h-8 w-8 rounded text-base transition ${
              status.applied
                ? "bg-emerald-100 text-emerald-700"
                : "text-zinc-400 hover:bg-zinc-100"
            }`}
          >
            ✓
          </button>
          <button
            onClick={() => setShowNotes((v) => !v)}
            aria-label="Notes"
            title="Notes"
            className={`h-8 w-8 rounded text-base transition ${
              showNotes ? "bg-zinc-200" : "text-zinc-400 hover:bg-zinc-100"
            }`}
          >
            ✎
          </button>
        </div>
      </header>

      {role.pitch && (
        <p className="mt-3 text-sm text-zinc-700">{role.pitch}</p>
      )}

      {topResp.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-700">
          {topResp.map((r, idx) => (
            <li key={idx}>{r}</li>
          ))}
        </ul>
      )}
      {restResp > 0 && (
        <p className="mt-1 text-xs text-zinc-500">+ {restResp} more responsibilities</p>
      )}

      {status.applied && status.applied_at && (
        <p className="mt-3 text-xs text-emerald-700">
          Applied {new Date(status.applied_at).toLocaleString()}
        </p>
      )}

      {showNotes && (
        <div className="mt-3">
          <textarea
            defaultValue={status.notes ?? ""}
            onBlur={(e) => {
              if (e.target.value !== status.notes) saveNotes(e.target.value);
            }}
            placeholder="Notes for this role…"
            className="block h-20 w-full resize-y rounded border border-zinc-300 bg-white p-2 text-sm focus:border-zinc-500 focus:outline-none"
          />
          <p className="mt-1 text-xs text-zinc-400">
            {savingNotes ? "Saving…" : "Auto-saves on blur."}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
        <GenerateButton
          slug={role.slug}
          hasGenerated={(status.resume_versions?.length ?? 0) > 0}
        />
        <button
          onClick={() => setShowJD((v) => !v)}
          className="rounded border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          {showJD ? "Hide" : "View"} JD details
        </button>
        <Link
          href={`/role/${role.slug}`}
          className="rounded border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          Open role page →
        </Link>
      </div>

      {showJD && (
        <div className="mt-4 rounded bg-zinc-50 p-3 text-sm">
          <JDDetails role={role} />
        </div>
      )}
    </article>
  );
}

function JDDetails({ role }: { role: ParsedRole }) {
  const Section = ({
    title,
    items,
  }: {
    title: string;
    items: string[];
  }) =>
    items.length === 0 ? null : (
      <div className="mt-3">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
          {title}
        </h4>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-zinc-700">
          {items.map((it, idx) => (
            <li key={idx}>{it}</li>
          ))}
        </ul>
      </div>
    );

  return (
    <>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-zinc-600">
        {role.board && (
          <>
            <dt className="font-medium">Board</dt>
            <dd>{role.board}</dd>
          </>
        )}
        {role.posted && (
          <>
            <dt className="font-medium">Posted</dt>
            <dd>{role.posted}</dd>
          </>
        )}
      </dl>
      <Section title="Responsibilities" items={role.responsibilities} />
      <Section title="Must-have" items={role.must_have} />
      <Section title="Nice-to-have" items={role.nice_to_have} />
      <Section title="Tech / tools" items={role.tech} />
      <Section title="AI leverage hooks" items={role.ai_leverage} />
      {role.match_notes && (
        <div className="mt-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Match notes
          </h4>
          <p className="mt-1 text-zinc-700">{role.match_notes}</p>
        </div>
      )}
    </>
  );
}
