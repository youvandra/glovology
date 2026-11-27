import { product } from "@app/config/constants";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "../../components/ui/ButtonLink";

// Replace the copy after the PRD: what it does in two plain sentences, then the loss with a number.
export function LandingPage() {
  return (
    <main>
      <header className="page flex h-16 items-center justify-between">
        <span className="font-medium">{product.name}</span>
        <ButtonLink to="/" variant="quiet">
          Open App
        </ButtonLink>
      </header>

      <section className="band page">
        <p className="text-eyebrow uppercase text-ink-3">For people at the bench</p>
        <h1 className="mt-4 max-w-3xl font-display text-h1">{product.tagline}</h1>
        <p className="mt-6 max-w-2xl text-lead text-ink-2">
          One sentence a stranger can repeat: who loses what, how often, and what this does about it.
        </p>
        <div className="mt-10 flex gap-3">
          <ButtonLink to="/">
            Open App <ArrowRight size={16} aria-hidden />
          </ButtonLink>
        </div>
      </section>

      <section className="band page border-t border-line">
        <h2 className="text-h2">How it works</h2>
        <ol className="mt-8 grid gap-6 text-body text-ink-2 md:grid-cols-3">
          <li>1. First step in plain words.</li>
          <li>2. Second step.</li>
          <li>3. What the user gets, with the number.</li>
        </ol>
      </section>
    </main>
  );
}
