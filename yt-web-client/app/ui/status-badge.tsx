import type { ReactNode } from "react";

export type StatusTone = "brand" | "ready" | "pending" | "danger" | "neutral";

const toneClassNames: Record<StatusTone, string> = {
  brand: "border-brand/15 bg-brand-soft text-brand-ink",
  ready: "border-ready/12 bg-ready-soft text-ready",
  pending: "border-pending/15 bg-pending-soft text-pending",
  danger: "border-danger/12 bg-danger-soft text-danger",
  neutral: "border-line-strong/70 bg-background text-foreground/75",
};

const toneDotClassNames: Record<StatusTone, string> = {
  brand: "bg-brand",
  ready: "bg-ready",
  pending: "bg-pending",
  danger: "bg-danger",
  neutral: "bg-foreground/40",
};

type StatusBadgeProps = {
  children: ReactNode;
  tone: StatusTone;
  className?: string;
};

export default function StatusBadge({
  children,
  tone,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={[
        "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]",
        toneClassNames[tone],
        className,
      ].join(" ")}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${toneDotClassNames[tone]}`} />
      {children}
    </span>
  );
}
