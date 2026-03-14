import type { ReactNode } from "react";

export type StatusTone = "brand" | "ready" | "pending" | "danger" | "neutral";

const toneClassNames: Record<StatusTone, string> = {
  brand: "border-brand/15 bg-brand-soft text-brand-ink",
  ready: "border-ready/12 bg-ready-soft text-ready",
  pending: "border-pending/15 bg-pending-soft text-pending",
  danger: "border-danger/12 bg-danger-soft text-danger",
  neutral: "border-line-strong/70 bg-background text-foreground/75",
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
        "inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]",
        toneClassNames[tone],
        className,
      ].join(" ")}
    >
      {children}
    </span>
  );
}
