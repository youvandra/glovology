import { product } from "@app/config/constants";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "../../components/ui/ButtonLink";

const SAMPLE_RUN = "./?sample=run#/";

const sources = {
  lysis: "https://www.the-scientist.com/a-miscalculated-step-71962",
  mgcl2: "https://www.the-scientist.com/the-christmas-mix-up-71448",
  jamia: "https://academic.oup.com/jamia/article/26/3/269/5287977",
  errington: "https://elifesciences.org/articles/67995",
} as const;

const steps = [
  {
    title: "At the desk",
    body: "Paste a protocol or import a Notion page on the phone. A model splits it into short steps, and the number guard matches every volume, time, temperature and speed with the sentence it came from.",
  },
  {
    title: "Review",
    body: "A step with a number missing from its source is blocked until it is fixed. Each step that passes is the exact text that reaches the lens.",
  },
  {
    title: "At the bench",
    body: "Taps move through steps, a swipe starts the step's timer and another shows the source sentence. Timer warnings go to Telegram and the run record goes to Notion.",
  },
] as const;

const controls = [
  ["Tap", "Next step"],
  ["Double tap", "Back, or undo a fresh note"],
  ["Swipe down", "Start the step's timers"],
  ["Swipe up", "Show the protocol sentence for 6 s"],
  ["Head down", "Lens clears, running timers stay"],
] as const;

function Source({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-4">
      {children}
    </a>
  );
}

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
        <p className="text-eyebrow uppercase text-ink-3">For Even Realities G2 at the lab bench</p>
        <h1 className="mt-4 max-w-3xl font-display text-h1">{product.tagline}</h1>
        <p className="mt-6 max-w-2xl text-lead text-ink-2">
          {product.name} is a hands-free protocol runner. The protocol sits on the lens while gloves stay on,
          and each number on the lens has been matched with the protocol sentence it came from.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <a
            href={SAMPLE_RUN}
            className="inline-flex h-10 items-center gap-2 rounded-control bg-accent px-4 text-app-body font-medium text-accent-ink transition-colors duration-150 hover:opacity-90"
          >
            Try the Sample Run <ArrowRight size={16} aria-hidden />
          </a>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          <img
            src="./screens/lens-timer.png"
            alt="Lens showing step 1 of a plasmid miniprep: pellet 3 mL of culture at 8000 rpm for 3 min, its timer running"
            width={576}
            height={288}
            className="w-full rounded-card bg-lens p-2"
          />
          <img
            src="./screens/lens-step.png"
            alt="Lens showing step 2 of a plasmid miniprep: resuspend the pellet in 250 µL resuspension buffer"
            width={576}
            height={288}
            className="w-full rounded-card bg-lens p-2"
          />
        </div>
      </section>

      <section className="band page border-t border-line">
        <h2 className="text-h2">The number between the sheet and the pipette</h2>
        <div className="mt-8 grid max-w-3xl gap-5 text-body text-ink-2">
          <p>
            A graduate student made the lysis solution for a plasmid prep at 10 times the protocol amount and
            got no DNA (<Source href={sources.lysis}>The Scientist</Source>). Another used 25 mM MgCl2 where
            the PCR protocol said 50 mM and lost days finding the cause (
            <Source href={sources.mgcl2}>The Scientist</Source>).
          </p>
          <p>
            Lab rules keep phones away from gloved hands, so the protocol stays across the bench and each
            number travels to the pipette by memory. Copying a number by hand goes wrong nearly 4 times in 100
            in clinical settings (<Source href={sources.jamia}>JAMIA</Source>, 6,930 entries). Written
            protocols leave gaps too: none of 193 published cancer-biology experiments had enough detail to
            repeat (<Source href={sources.errington}>Errington et al. 2021</Source>).
          </p>
        </div>
      </section>

      <section className="band page border-t border-line">
        <h2 className="text-h2">How it works</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title}>
              <p className="num text-eyebrow uppercase text-ink-3">
                {i + 1}. {s.title}
              </p>
              <p className="mt-3 text-body text-ink-2">{s.body}</p>
            </li>
          ))}
        </ol>
        <table className="mt-12 w-full max-w-xl text-body">
          <tbody>
            {controls.map(([input, action]) => (
              <tr key={input} className="border-t border-line">
                <td className="py-2 pr-6 font-medium">{input}</td>
                <td className="py-2 text-ink-2">{action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
