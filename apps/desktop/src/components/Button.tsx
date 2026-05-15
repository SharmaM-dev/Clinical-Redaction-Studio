import type { ButtonHTMLAttributes, PropsWithChildren } from "react";
import { cn } from "../lib/utils";

type Variant = "primary" | "secondary" | "danger" | "ghost";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ children, className, variant = "secondary", ...props }: PropsWithChildren<Props>) {
  const variants: Record<Variant, string> = {
    primary: "bg-primary text-paper shadow-sm hover:bg-accentDeep",
    secondary: "border border-border bg-paper/85 text-foreground shadow-sm hover:bg-surface",
    danger: "bg-danger text-white hover:bg-red-800",
    ghost: "text-foreground hover:bg-primaryMuted",
  };
  return (
    <button
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
