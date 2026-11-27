import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "solid" | "quiet" | "danger" };

const variants = {
  solid: "bg-accent text-accent-ink hover:opacity-90",
  quiet: "border border-line bg-surface text-ink hover:bg-sunken",
  danger: "border border-danger/40 bg-surface text-danger hover:bg-sunken",
} as const;

export function Button({ variant = "solid", className = "", type = "button", ...rest }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 text-app-body font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}
