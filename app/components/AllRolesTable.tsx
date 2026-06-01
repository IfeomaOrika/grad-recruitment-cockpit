"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Chip, flagTone } from "./Chip";
import type { Outcome } from "@/lib/types";

export type Row = {
  slug: string;
  title: string;
  company: string;
  apply_url: string;
  date_sourced: string;
  comp: string | null;
  location: string | null;
  flags: string[];
  pitch: string | null;
  body: string;
  favorite: boolean;
  applied: boolean;
  applied_at: string | null;
  outcome: Outcome | null;
};

type StatusFilter = "all" | "not-applied" | "applied" | Outcome;
type TitleFilter = "all" | "PM" | "Growth PM" | "Senior PM";

export function AllRolesTable({ rows }: { rows: Row[] }) {
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [titleFilter, setTitleFilter] = useState<TitleFilter>("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (from && r.date_sourced < from) return false;
      if (to && r.date_sourced > to) return false;

      if (favoritesOnly && !r.favorite) return false;

      if (statusFilter !== "all") {
        if (statusFilter === "applied" && !r.applied) return false;
        if (statusFilter === "not-applied" && r.applied) return false;
        if (
          ["interview", "offer", "rejected", "ghosted", "withdrew"].includes(
            statusFilter,
          )
        ) {
          if (r.outcome !== statusFilter) return false;
        }
      }

      if (titleFilter !== "all") {
        const t = r.title.toLowerCase();
        if (titleFilter === "Growth PM" && !t.includes("growth")) return false;
        if (
          titleFilter === "Senior PM" &&
          !(t.includes("senior") || t.startsWith("sr"))
        )
          return false;
        if (
          titleFilter === "PM" &&
          (t.includes("growth") || t.includes("senior") || t.startsWith("sr"))
        )
          return false;
      }

      if (q) {
        const hay = `${r.title} ${r.company} ${r.body}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, from, to, statusFilter, titleFilter, favoritesOnly, search]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded border border-zinc-200 bg-white p-3">
        <Field label="From">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded border border-zinc-300 px-2 py-1 text-sm"
          />
        </Field>
        <Field label="To">
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded border border-zinc-300 px-2 py-1 text-sm"
          />
        </Field>
        <Field label="Status">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded border border-zinc-300 px-2 py-1 text-sm"
          >
            <option value="all">All</option>
            <option value="not-applied">Not applied</option>
            <option value="applied">Applied</option>
            <option value="interview">Interview</option>
            <option value="offer">Offer</option>
            <option value="rejected">Rejected</option>
            <option value="ghosted">Ghosted</option>
            <option value="withdrew">Withdrew</option>
          </select>
        </Field>
        <Field label="Title">
          <select
            value={titleFilter}
            onChange={(e) => setTitleFilter(e.target.value as TitleFilter)}
            className="rounded border border-zinc-300 px-2 py-1 text-sm"
          >
            <option value="all">All</option>
            <option value="PM">PM</option>
            <option value="Growth PM">Growth PM</option>
            <option value="Senior PM">Senior PM</option>
          </select>
        </Field>
        <Field label="Search">
          <input
            type="search"
            placeholder="company / title / body"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-60 rounded border border-zinc-300 px-2 py-1 text-sm"
          />
        </Field>
        <label className="ml-auto flex items-center gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={favoritesOnly}
            onChange={(e) => setFavoritesOnly(e.target.checked)}
          />
          Favorites only
        </label>
      </div>

      <p className="mb-2 text-xs text-zinc-500">
        Showing {filtered.length} of {rows.length}
      </p>

      <div className="overflow-x-auto rounded border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2">Company</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Comp</th>
              <th className="px-3 py-2">★</th>
              <th className="px-3 py-2">Applied</th>
              <th className="px-3 py-2">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr
                key={r.slug}
                className="cursor-pointer border-t border-zinc-100 hover:bg-zinc-50"
                onClick={() => {
                  window.location.href = `/role/${r.slug}`;
                }}
              >
                <td className="px-3 py-2 align-top text-zinc-500">
                  {r.date_sourced}
                </td>
                <td className="px-3 py-2 align-top">
                  <Link
                    href={`/role/${r.slug}`}
                    className="font-medium text-zinc-900 hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {r.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {r.flags.slice(0, 4).map((f) => (
                      <Chip key={f} tone={flagTone(f)}>
                        {f}
                      </Chip>
                    ))}
                  </div>
                </td>
                <td className="px-3 py-2 align-top">{r.company}</td>
                <td className="px-3 py-2 align-top">
                  <StatusBadge applied={r.applied} outcome={r.outcome} />
                </td>
                <td className="px-3 py-2 align-top text-zinc-600">
                  {r.comp ?? "—"}
                </td>
                <td className="px-3 py-2 align-top text-amber-500">
                  {r.favorite ? "★" : ""}
                </td>
                <td className="px-3 py-2 align-top text-zinc-500">
                  {r.applied_at ? new Date(r.applied_at).toLocaleDateString() : "—"}
                </td>
                <td className="px-3 py-2 align-top text-zinc-500">
                  {r.outcome ?? "—"}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-zinc-400">
                  No roles match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-zinc-500">
      <span>{label}</span>
      {children}
    </label>
  );
}

function StatusBadge({
  applied,
  outcome,
}: {
  applied: boolean;
  outcome: Outcome | null;
}) {
  if (outcome === "offer") return <Chip tone="success">offer</Chip>;
  if (outcome === "interview") return <Chip tone="info">interview</Chip>;
  if (outcome === "rejected") return <Chip tone="danger">rejected</Chip>;
  if (outcome === "ghosted") return <Chip tone="warning">ghosted</Chip>;
  if (outcome === "withdrew") return <Chip tone="neutral">withdrew</Chip>;
  if (applied) return <Chip tone="success">applied</Chip>;
  return <Chip tone="neutral">not applied</Chip>;
}
