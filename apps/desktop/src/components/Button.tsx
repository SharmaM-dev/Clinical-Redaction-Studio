import type { ButtonHTMLAttributes, PropsWithChildren } from "react";
import { cn } from "../lib/utils";

type Variant = "primary" | "secondary" | "danger" | "ghost";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ children, className, variant = "secondary", ...props }: PropsWithChildren<Props>) {
  const variants: Record<Variant, string> = {
    primary: "bg-slate-950 text-white shadow-sm hover:bg-slate-800",
    secondary: "border border-slate-300 bg-white text-foreground shadow-sm hover:bg-slate-50",
    danger: "bg-danger text-white hover:bg-red-800",
    ghost: "text-foreground hover:bg-slate-100",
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
