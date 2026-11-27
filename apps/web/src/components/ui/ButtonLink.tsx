import type { ReactNode } from "react";
import { Link } from "react-router";

type Props = { to: string; children: ReactNode; variant?: "solid" | "quiet" };

const variants = {
  solid: "bg-accent text-accent-ink hover:opacity-90",
  quiet: "border border-line bg-surface text-ink hover:bg-sunken",
} as const;

export function ButtonLink({ to, children, variant = "solid" }: Props) {
  return (
    <Link
      to={to}
      className={`inline-flex h-10 items-center gap-2 rounded-control px-4 text-app-body font-medium transition-colors duration-150 ${variants[variant]}`}
    >
      {children}
    </Link>
  );
}
