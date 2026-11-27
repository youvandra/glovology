import { product } from "@app/config/constants";
import { formatUsd } from "@app/core/format";

// App scale (13px body, measured off Morpho): dense, every state designed — empty, loading, error, done.
// Motion only where it explains cause and effect (04-motion.md); content never waits on it.
export function DashboardPage() {
  return (
    <main className="page py-8">
      <h1 className="text-app-title font-medium">{product.name}</h1>
      <section className="mt-6 rounded-card border border-line bg-surface p-6 shadow-card">
        <p className="text-app-label uppercase text-ink-3">Balance</p>
        <p className="figure mt-2 text-app-figure">{formatUsd(0)}</p>
        <p className="mt-2 text-app-body text-ink-2">Nothing here yet. Connect a wallet to start.</p>
      </section>
    </main>
  );
}
