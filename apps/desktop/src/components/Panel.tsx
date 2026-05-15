import type { PropsWithChildren } from "react";
import { cn } from "../lib/utils";

export function Panel({ children, className }: PropsWithChildren<{ className?: string }>) {
  return <section className={cn("rounded-xl border border-border bg-paper shadow-panel", className)}>{children}</section>;
}
