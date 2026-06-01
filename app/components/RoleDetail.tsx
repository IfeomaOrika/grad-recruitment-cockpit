"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Chip, flagTone } from "./Chip";
import { GenerateButton } from "./GenerateButton";
import { renderMarkdown } from "@/lib/md";
import type { Outcome, ParsedRole, RoleStatus } from "@/lib/types";

type Versions = {
  resume_versions: string[];
  cover_letter_versions: string[];
};

type Props = {
  role: ParsedRole;
  initialStatus: RoleStatus | null;
  versions: Versions;
  initialResume: string | null;
  initialCoverLetter: string | null;
};

type ArtifactKind = "resume" | "cover-letter";

/** Map a markdown filename like "resume.v2.md" to its sibling PDF URL. */
function pdfUrlFor(slug: string, mdFilename: string | null): string | null {
  if (!mdFilename) return null;
  const stem = mdFilename.replace(/\.md$/, "");
  return `/api/applications/${slug}/file/${stem}.pdf`;
}

export function RoleDetail({
  role,
  initialStatus,
  versions,
  initialResume,
  initialCoverLetter,
}: Props) {
  const [status, setStatus] = useState<RoleStatus | null>(initialStatus);
  const [resumeVersion, setResumeVersion] = useState(
    versions.resume_versions[0] ?? null,
  );
  const [coverVersion, setCoverVersion] = useState(
    versions.cover_letter_versions[0] ?? null,
  );
  const [resumeContent, setResumeContent] = useState<string | null>(initialResume);
  const [coverContent, setCoverContent] = useState<string | null>(initialCoverLetter);
  // Bumped on every PDF (re-)render to bust the iframe cache.
  const [pdfBust, setPdfBust] = useState<number>(() => Date.now());
  // Per-artifact view mode: "pdf" inline preview vs "md" markdown render.
  const [resumeView, setResumeView] = useState<"pdf" | "md">("pdf");
  const [coverView, setCoverView] = useState<"pdf" | "md">("pdf");
  // True while the PDF render is in flight after generation. We expose the
  // markdown immediately and overlay a "Rendering PDF…" message in the PDF
  // pane until pdfsReady fires.
  const [pdfsReady, setPdfsReady] = useState<boolean>(true);

  useEffect(() => {
    if (!resumeVersion) {
      setResumeContent(null);
      return;
    }
    fetch(`/api/applications/${role.slug}/${resumeVersion}`)
      .then((r) => r.json())
      .then((d) => setResumeContent(d.content ?? null))
      .catch(() => setResumeContent(null));
  }, [role.slug, resumeVersion]);

  useEffect(() => {
    if (!coverVersion) {
      setCoverContent(null);
      return;
    }
    fetch(`/api/applications/${role.slug}/${coverVersion}`)
      .then((r) => r.json())
      .then((d) => setCoverContent(d.content ?? null))
      .catch(() => setCoverContent(null));
  }, [role.slug, coverVersion]);

  const patch = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/status", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: role.slug, ...body }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { status: RoleStatus };
    setStatus(data.status);
  };

  const copy = async (text: string | null) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
  };

  const downloadMd = (filename: string, text: string | null) => {
    if (!text) return;
    const blob = new Blob([text], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasGen = (status?.resume_versions.length ?? 0) > 0;

  const resumeHtml = useMemo(
    () => (resumeContent ? renderMarkdown(resumeContent) : ""),
    [resumeContent],
  );
  const coverHtml = useMemo(
    () => (coverContent ? renderMarkdown(coverContent) : ""),
    [coverContent],
  );

  const resumePdfBase = pdfUrlFor(role.slug, resumeVersion);
  const coverPdfBase = pdfUrlFor(role.slug, coverVersion);

  return (
    <div>
      <div className="mb-4 flex items-center gap-4 text-sm text-zinc-600">
        <button
          type="button"
          onClick={() => {
            if (window.history.length > 1) {
              window.history.back();
            } else {
              window.location.href = "/";
            }
          }}
          className="hover:text-black"
        >
          ← Back
        </button>
        <Link href="/" className="hover:text-black">
          Today
        </Link>
        <Link href="/all" className="hover:text-black">
          All roles
        </Link>
      </div>

      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">{role.title}</h1>
        <p className="mt-1 text-zinc-600">{role.company}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {role.comp && <Chip>{role.comp}</Chip>}
          {role.location && (
            <Chip>
              {role.location.length > 80
                ? role.location.slice(0, 80) + "…"
                : role.location}
            </Chip>
          )}
          <Chip tone="neutral">sourced {role.date_sourced}</Chip>
          {role.flags.map((f) => (
            <Chip key={f} tone={flagTone(f)}>
              {f}
            </Chip>
          ))}
        </div>
      </header>

      {/* Status panel */}
      <section className="mb-6 rounded-lg border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={status?.favorite ?? false}
              onChange={(e) => patch({ favorite: e.target.checked })}
            />
            Favorite ★
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={status?.applied ?? false}
              onChange={(e) => patch({ applied: e.target.checked })}
            />
            Applied
            {status?.applied_at && (
              <span className="text-xs text-zinc-500">
                ({new Date(status.applied_at).toLocaleString()})
              </span>
            )}
          </label>
          <label className="flex items-center gap-2 text-sm">
            Outcome:
            <select
              value={status?.outcome ?? ""}
              onChange={(e) =>
                patch({
                  outcome: (e.target.value || null) as Outcome | null,
                })
              }
              className="rounded border border-zinc-300 px-2 py-1 text-sm"
            >
              <option value="">—</option>
              <option value="interview">interview</option>
              <option value="offer">offer</option>
              <option value="rejected">rejected</option>
              <option value="ghosted">ghosted</option>
              <option value="withdrew">withdrew</option>
            </select>
          </label>
          <a
            href={role.apply_url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
          >
            Open apply URL ↗
          </a>
        </div>
        <div className="mt-3">
          <textarea
            defaultValue={status?.notes ?? ""}
            onBlur={(e) =>
              e.target.value !== (status?.notes ?? "") &&
              patch({ notes: e.target.value })
            }
            placeholder="Notes…"
            className="block h-20 w-full resize-y rounded border border-zinc-300 bg-white p-2 text-sm focus:border-zinc-500 focus:outline-none"
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: JD */}
        <section>
          <h2 className="mb-3 text-lg font-semibold">Job description</h2>
          <div className="rounded-lg border border-zinc-200 bg-white p-4">
            {role.pitch && (
              <p className="mb-3 text-sm font-medium text-zinc-800">
                {role.pitch}
              </p>
            )}
            <FieldGroup label="Posted" value={role.posted} />
            <FieldGroup label="Board" value={role.board} />
            <ListField label="Responsibilities" items={role.responsibilities} />
            <ListField label="Must-have" items={role.must_have} />
            <ListField label="Nice-to-have" items={role.nice_to_have} />
            <ListField label="Tech / tools" items={role.tech} />
            <ListField label="AI leverage hooks" items={role.ai_leverage} />
            {role.match_notes && (
              <div className="mt-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Match notes
                </h4>
                <p className="mt-1 text-sm text-zinc-700">{role.match_notes}</p>
              </div>
            )}
          </div>
        </section>

        {/* Right: Generated */}
        <section>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">Generated artifacts</h2>
            <GenerateButton
              slug={role.slug}
              hasGenerated={hasGen}
              onPreview={({ resume_markdown, cover_letter_markdown }) => {
                if (resume_markdown) setResumeContent(resume_markdown);
                if (cover_letter_markdown) setCoverContent(cover_letter_markdown);
                setPdfsReady(false);
              }}
              onPdfsReady={() => {
                setPdfsReady(true);
                // Bust iframe + download URL caches now that the new PDFs
                // exist on disk.
                setPdfBust(Date.now());
              }}
            />
          </div>

          {!hasGen ? (
            <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
              No resume or cover letter yet. Click{" "}
              <strong>Generate resume + CL</strong> to create the first version.
            </div>
          ) : (
            <div className="space-y-6">
              <Artifact
                kind="resume"
                title="Resume"
                slug={role.slug}
                versions={versions.resume_versions}
                version={resumeVersion}
                setVersion={setResumeVersion}
                content={resumeContent}
                html={resumeHtml}
                pdfBase={resumePdfBase}
                pdfBust={pdfBust}
                pdfsReady={pdfsReady}
                view={resumeView}
                setView={setResumeView}
                onCopy={() => copy(resumeContent)}
                onDownloadMd={() =>
                  downloadMd(
                    `${role.slug}-${resumeVersion ?? "resume"}.md`,
                    resumeContent,
                  )
                }
              />
              <Artifact
                kind="cover-letter"
                title="Cover letter"
                slug={role.slug}
                versions={versions.cover_letter_versions}
                version={coverVersion}
                setVersion={setCoverVersion}
                content={coverContent}
                html={coverHtml}
                pdfBase={coverPdfBase}
                pdfBust={pdfBust}
                pdfsReady={pdfsReady}
                view={coverView}
                setView={setCoverView}
                onCopy={() => copy(coverContent)}
                onDownloadMd={() =>
                  downloadMd(
                    `${role.slug}-${coverVersion ?? "cover-letter"}.md`,
                    coverContent,
                  )
                }
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function FieldGroup({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  if (!value) return null;
  return (
    <p className="text-xs text-zinc-500">
      <span className="font-medium text-zinc-700">{label}: </span>
      <span className="text-zinc-600">{value}</span>
    </p>
  );
}

function ListField({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {label}
      </h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-zinc-700">
        {items.map((it, idx) => (
          <li key={idx}>{it}</li>
        ))}
      </ul>
    </div>
  );
}

function Artifact({
  kind,
  title,
  slug,
  versions,
  version,
  setVersion,
  content,
  html,
  pdfBase,
  pdfBust,
  pdfsReady,
  view,
  setView,
  onCopy,
  onDownloadMd,
}: {
  kind: ArtifactKind;
  title: string;
  slug: string;
  versions: string[];
  version: string | null;
  setVersion: (v: string) => void;
  content: string | null;
  html: string;
  pdfBase: string | null;
  pdfBust: number;
  pdfsReady: boolean;
  view: "pdf" | "md";
  setView: (v: "pdf" | "md") => void;
  onCopy: () => void;
  onDownloadMd: () => void;
}) {
  // Cache-busting query string so the iframe and the download link both
  // refresh after a new PDF lands on disk.
  const pdfSrc = pdfBase ? `${pdfBase}?t=${pdfBust}` : null;
  const pdfDownload = pdfBase ? `${pdfBase}?download=1&t=${pdfBust}` : null;

  return (
    <div className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-4 py-2">
        <h3 className="font-semibold">{title}</h3>
        {versions.length > 1 && (
          <select
            value={version ?? ""}
            onChange={(e) => setVersion(e.target.value)}
            className="ml-2 rounded border border-zinc-300 px-2 py-1 text-xs"
          >
            {versions.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}
        {/* View toggle */}
        <div className="ml-2 inline-flex rounded border border-zinc-300 text-xs">
          <button
            onClick={() => setView("pdf")}
            className={`px-2 py-1 ${view === "pdf" ? "bg-zinc-900 text-white" : "hover:bg-zinc-50"}`}
            type="button"
          >
            PDF
          </button>
          <button
            onClick={() => setView("md")}
            className={`px-2 py-1 ${view === "md" ? "bg-zinc-900 text-white" : "hover:bg-zinc-50"}`}
            type="button"
          >
            Markdown
          </button>
        </div>
        <div className="ml-auto flex gap-2">
          {pdfDownload && (
            <a
              href={pdfDownload}
              className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50"
            >
              Download PDF
            </a>
          )}
          <button
            onClick={onCopy}
            disabled={!content}
            className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-50"
          >
            Copy MD
          </button>
          <button
            onClick={onDownloadMd}
            disabled={!content}
            className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-50"
          >
            Download .md
          </button>
        </div>
      </div>
      <div className="p-0">
        {view === "pdf" ? (
          <div className="relative">
            {!pdfsReady && (
              <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
                Rendering PDF… markdown shown below in the meantime.
              </div>
            )}
            {pdfSrc ? (
              <iframe
                key={pdfSrc /* re-mount on bust */}
                src={pdfSrc}
                title={`${title} PDF`}
                className="h-[800px] w-full"
              />
            ) : (
              <div className="p-4 text-sm text-zinc-500">
                No PDF yet. Click <strong>Regenerate resume + CL</strong> to
                produce one.
              </div>
            )}
            {!pdfsReady && content && (
              <div className="border-t border-zinc-200 p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Markdown preview (PDF still rendering)
                </p>
                <div
                  className="prose-md max-w-none text-sm"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="p-4">
            {content ? (
              <div
                className="prose-md max-w-none text-sm"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : (
              <p className="text-sm text-zinc-500">Loading…</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
