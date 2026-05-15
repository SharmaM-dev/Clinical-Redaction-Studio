import type { PropsWithChildren } from "react";
import { cn } from "../lib/utils";

export function Badge({ children, tone = "neutral" }: PropsWithChildren<{ tone?: "neutral" | "green" | "amber" | "red" | "blue" }>) {
  const tones = {
    neutral: "bg-surface2 text-[#5c574e]",
    green: "bg-primaryMuted text-accentDeep",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800",
    blue: "bg-blue-100 text-blue-800",
  };
  return <span className={cn("inline-flex rounded px-2 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}
