"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RunNowButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/run-now", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.message ?? `Run failed (${res.status})`);
      } else {
        setMsg("Run complete. Refreshing…");
        setTimeout(() => router.refresh(), 600);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <button
        onClick={run}
        disabled={loading}
        className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
      >
        {loading ? "Running…" : "Run now"}
      </button>
      {msg && <p className="mt-2 text-sm text-emerald-700">{msg}</p>}
      {err && (
        <p className="mt-2 text-sm text-rose-700">
          {err}
        </p>
      )}
    </div>
  );
}
