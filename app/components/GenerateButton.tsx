"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  slug: string;
  hasGenerated: boolean;
  // Optional callbacks so the parent can stream the markdown preview into
  // the page the moment it lands, before PDF rendering finishes.
  onPreview?: (preview: {
    resume_markdown: string | null;
    cover_letter_markdown: string | null;
  }) => void;
  onPdfsReady?: () => void;
};

type Stage =
  | "idle"
  | "verifying"
  | "tailoring"
  | "rendering"
  | "done"
  | "error";

const STAGE_LABEL: Record<Stage, string> = {
  idle: "",
  verifying: "Verifying live JD…",
  tailoring: "Tailoring with Claude (this takes ~3–4 minutes)…",
  rendering: "Rendering PDFs…",
  done: "Done",
  error: "Failed",
};

type JdUsed =
  | "live"
  | "live-matched-cache"
  | "live-changed-from-cache"
  | "live-rendered";

type GenerateOk = {
  status: "ok";
  resume_markdown: string;
  cover_letter_markdown: string;
  jd_used?: JdUsed;
};

type GenerateNeedsAnswers = {
  status: "needs_answers";
  needs_answers?: true;
  adjacency_questions: string[];
  jd_used?: JdUsed;
  preview?: {
    resume_markdown?: string | null;
    cover_letter_markdown?: string | null;
  };
};

type GenerateError = {
  error: string;
  message?: string;
  reason?: string;
  stderr_excerpt?: string;
  raw?: string;
  last_known_jd_excerpt?: string;
};

type StaleJdBanner = {
  reason: string;
  excerpt: string;
};

type FetchFailedBanner = {
  reason: string;
};

type CliBanner = {
  kind: "cli_unavailable" | "cli_failed";
  reason: string;
  stderr_excerpt?: string;
};

function jdUsedLabel(jdUsed: JdUsed | undefined | null): string | null {
  if (!jdUsed) return null;
  switch (jdUsed) {
    case "live-matched-cache":
      return "Tailored against live JD (matched cache)";
    case "live-changed-from-cache":
      return "Tailored against live JD (cache was stale — refreshed)";
    case "live":
      return "Tailored against live JD";
    case "live-rendered":
      return "Tailored against live JD (fetched via headless render)";
    default:
      return null;
  }
}

export function GenerateButton({
  slug,
  hasGenerated,
  onPreview,
  onPdfsReady,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [questions, setQuestions] = useState<string[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [staleBanner, setStaleBanner] = useState<StaleJdBanner | null>(null);
  const [fetchFailedBanner, setFetchFailedBanner] =
    useState<FetchFailedBanner | null>(null);
  const [cliBanner, setCliBanner] = useState<CliBanner | null>(null);
  const [lastBody, setLastBody] = useState<Record<string, unknown> | null>(null);
  const [jdUsed, setJdUsed] = useState<JdUsed | null>(null);

  // Timer ref for the verifying → tailoring auto-transition.
  const stageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
    };
  }, []);

  /**
   * Fire-and-await PDF rendering. Re-uses the slug; renders both artifacts
   * in parallel because the render-pdf script spawns its own browser per
   * call and they're independent.
   */
  const renderBothPdfs = async () => {
    const types = ["resume", "cover-letter"] as const;
    await Promise.all(
      types.map((t) =>
        fetch("/api/render-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, type: t }),
        }).then((r) => r.json().catch(() => null)),
      ),
    );
  };

  const post = async (postBody: Record<string, unknown>) => {
    setErrorMsg(null);
    setStaleBanner(null);
    setFetchFailedBanner(null);
    setCliBanner(null);
    setLastBody(postBody);
    setLoading(true);
    setStage("verifying");
    if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
    // After ~3s we assume the live-JD verification has completed and the
    // slow LLM call has begun. The API doesn't stream stages, so this is
    // a heuristic — but the verify step is consistently fast.
    stageTimerRef.current = setTimeout(() => {
      setStage((s) => (s === "verifying" ? "tailoring" : s));
    }, 3000);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, ...postBody }),
      });
      const data = (await res.json()) as
        | GenerateOk
        | GenerateNeedsAnswers
        | GenerateError;

      if (!res.ok) {
        const err = data as GenerateError;
        setStage("error");
        if (err.error === "stale_jd" && res.status === 410) {
          setStaleBanner({
            reason: err.reason ?? "Live page check failed.",
            excerpt: err.last_known_jd_excerpt ?? "",
          });
        } else if (err.error === "fetch_failed" && res.status === 500) {
          setFetchFailedBanner({
            reason: err.reason ?? "Network error fetching the live JD.",
          });
        } else if (
          err.error === "cli_unavailable" ||
          err.error === "cli_failed"
        ) {
          setCliBanner({
            kind: err.error,
            reason: err.reason ?? "claude CLI subprocess failed.",
            stderr_excerpt: err.stderr_excerpt,
          });
        } else {
          setErrorMsg(
            err.message ?? err.reason ?? `Generation failed (${res.status})`,
          );
        }
        return;
      }

      const okData = data as GenerateOk | GenerateNeedsAnswers;
      if (okData.jd_used) setJdUsed(okData.jd_used);

      if ("status" in okData && okData.status === "needs_answers") {
        setQuestions(okData.adjacency_questions);
        setAnswers({});
        // Pause progress while we wait for the user — they'll re-submit.
        setStage("idle");
        // Surface the round-trip-1 preview so you can read while
        // answering the adjacency questions.
        if (onPreview && okData.preview) {
          onPreview({
            resume_markdown: okData.preview.resume_markdown ?? null,
            cover_letter_markdown:
              okData.preview.cover_letter_markdown ?? null,
          });
        }
        return;
      }

      if ("status" in okData && okData.status === "ok") {
        setQuestions(null);
        // Surface markdown immediately so the user sees something while the
        // PDF renders in the background.
        if (onPreview) {
          onPreview({
            resume_markdown: okData.resume_markdown ?? null,
            cover_letter_markdown: okData.cover_letter_markdown ?? null,
          });
        }
        // Render both PDFs in parallel.
        setStage("rendering");
        try {
          await renderBothPdfs();
        } catch {
          // Non-fatal — the markdown is already saved; the user can hit
          // "Re-render PDFs" later if we surface that. For now, log only.
        }
        setStage("done");
        if (onPdfsReady) onPdfsReady();
        // Refresh server components so the role page picks up new versions.
        router.refresh();
      }
    } catch (e) {
      setStage("error");
      setErrorMsg((e as Error).message);
    } finally {
      setLoading(false);
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
    }
  };

  const submitAnswers = async () => {
    if (!questions) return;
    const payload = questions.map((q, idx) => ({
      question: q,
      answer: answers[idx] ?? "",
    }));
    await post({ answers: payload });
  };

  const retryLast = () => {
    void post(lastBody ?? {});
  };

  const chipText = jdUsedLabel(jdUsed);

  const stageLabel = STAGE_LABEL[stage];
  const showStagePill = stage !== "idle" && stage !== "error";
  const stageColor =
    stage === "done"
      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
      : "border-sky-300 bg-sky-50 text-sky-800";

  return (
    <>
      <button
        onClick={() => post({})}
        disabled={loading}
        className="rounded bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
      >
        {loading
          ? "Generating…"
          : hasGenerated
            ? "Regenerate resume + CL"
            : "Generate resume + CL"}
      </button>

      {showStagePill && (
        <span
          className={`ml-2 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs ${stageColor}`}
        >
          {stage !== "done" && (
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-current" />
          )}
          {stageLabel}
        </span>
      )}

      {chipText && !loading && !staleBanner && !fetchFailedBanner && (
        <span className="ml-2 inline-block rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">
          {chipText}
        </span>
      )}

      {cliBanner && (
        <div className="mt-2 w-full rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">
            {cliBanner.kind === "cli_unavailable"
              ? "claude CLI not available."
              : "claude CLI subprocess failed."}
          </p>
          {cliBanner.kind === "cli_unavailable" ? (
            <p className="mt-1">
              The <code className="rounded bg-amber-100 px-1">claude</code> CLI
              isn&apos;t on PATH. Make sure Claude Code is installed:{" "}
              <code className="rounded bg-amber-100 px-1">
                npm install -g @anthropic-ai/claude-code
              </code>{" "}
              or restart the dev server in a shell where{" "}
              <code className="rounded bg-amber-100 px-1">claude --version</code>{" "}
              works.
            </p>
          ) : (
            <p className="mt-1">{cliBanner.reason}</p>
          )}
          {cliBanner.stderr_excerpt && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-amber-800">
                Show stderr excerpt
              </summary>
              <pre className="mt-1 whitespace-pre-wrap rounded bg-amber-100 p-2 text-xs text-amber-900">
                {cliBanner.stderr_excerpt}
              </pre>
            </details>
          )}
          <button
            onClick={retryLast}
            disabled={loading}
            className="mt-2 rounded bg-amber-900 px-3 py-1 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50"
          >
            {loading ? "Retrying…" : "Retry"}
          </button>
        </div>
      )}

      {staleBanner && (
        <div className="mt-2 w-full rounded border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
          <p className="font-medium">This posting is no longer live.</p>
          <p className="mt-1">
            This role&apos;s apply URL no longer points to a live posting (
            <span className="italic">{staleBanner.reason}</span>). Re-running
            the researcher tomorrow will pick up current listings.
          </p>
          {staleBanner.excerpt && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-rose-700">
                Show last-known JD excerpt
              </summary>
              <pre className="mt-1 whitespace-pre-wrap rounded bg-rose-100 p-2 text-xs text-rose-900">
                {staleBanner.excerpt}
              </pre>
            </details>
          )}
        </div>
      )}

      {fetchFailedBanner && (
        <div className="mt-2 w-full rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">Couldn&apos;t reach the job board.</p>
          <p className="mt-1">
            {fetchFailedBanner.reason} The posting itself may still be live —
            try again in a moment.
          </p>
          <button
            onClick={retryLast}
            disabled={loading}
            className="mt-2 rounded bg-amber-900 px-3 py-1 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50"
          >
            {loading ? "Retrying…" : "Retry"}
          </button>
        </div>
      )}

      {errorMsg && (
        <p className="mt-2 w-full rounded border border-rose-300 bg-rose-50 p-2 text-sm text-rose-800">
          {errorMsg}
        </p>
      )}

      {questions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">A few quick questions</h2>
            <p className="mt-1 text-sm text-zinc-600">
              The tailor needs your answers before finalizing. Skip any that
              don&apos;t apply (leave blank or write &quot;skip&quot;).
            </p>
            {chipText && (
              <p className="mt-2 inline-block rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">
                {chipText}
              </p>
            )}
            <div className="mt-4 space-y-4">
              {questions.map((q, idx) => (
                <div key={idx}>
                  <label className="block text-sm font-medium text-zinc-800">
                    {idx + 1}. {q}
                  </label>
                  <textarea
                    value={answers[idx] ?? ""}
                    onChange={(e) =>
                      setAnswers((a) => ({ ...a, [idx]: e.target.value }))
                    }
                    rows={2}
                    className="mt-1 w-full rounded border border-zinc-300 p-2 text-sm focus:border-zinc-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setQuestions(null)}
                disabled={loading}
                className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                onClick={submitAnswers}
                disabled={loading}
                className="rounded bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {loading ? "Generating…" : "Submit and finalize"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
