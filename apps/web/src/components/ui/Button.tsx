import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "solid" | "quiet" | "danger" };

// Same faces as the landing buttons: light primary, glass secondary, square edges.
const variants = {
  solid: "border border-site-stroke bg-site-ink text-site-bg hover:bg-site-white",
  quiet: "border border-site-stroke bg-site-button text-site-ink hover:bg-site-chip",
  danger: "border border-danger/50 bg-site-button text-danger hover:bg-site-chip",
} as const;

export function Button({ variant = "solid", className = "", type = "button", ...rest }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 text-site-small font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}
