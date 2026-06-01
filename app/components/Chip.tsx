type Tone = "neutral" | "warning" | "success" | "danger" | "info";

const TONE: Record<Tone, string> = {
  neutral: "bg-zinc-100 text-zinc-700",
  warning: "bg-amber-100 text-amber-800",
  success: "bg-emerald-100 text-emerald-800",
  danger: "bg-rose-100 text-rose-800",
  info: "bg-sky-100 text-sky-800",
};

export function Chip({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: Tone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}
    >
      {children}
    </span>
  );
}

export function flagTone(flag: string): Tone {
  if (flag === "BELOW FLOOR" || flag === "FOUNDER-OVERRIDE-CANDIDATE")
    return "danger";
  if (flag === "COMP UNKNOWN" || flag === "GEO-VERIFY" || flag === "OVERLAP-FLAG")
    return "warning";
  if (flag === "OVERLAP-OK" || flag === "OVERLAP-AMER") return "info";
  if (flag === "AI-LEVERAGE") return "success";
  if (flag === "JD UNVERIFIED") return "warning";
  if (flag === "UPDATED") return "info";
  return "neutral";
}
