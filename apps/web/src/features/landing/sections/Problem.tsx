import { Target } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { problem } from "../content";
import { BracketLabel, SectionTitle } from "../ui";

/**
 * Counts up once when the card scrolls into view (the Framer Counter: 2 s, ease-out). The final
 * number is in the markup from the start, so nothing depends on the animation running.
 */
function Counter({
  value,
  decimals,
  prefix,
  suffix,
}: {
  value: number;
  decimals: number;
  prefix: string;
  suffix: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const node = ref.current;
    if (!node || value === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / 2000);
          setShown(value * (1 - (1 - t) ** 3));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        setShown(0);
        frame = requestAnimationFrame(tick);
        // rAF stops in a hidden tab; the final number lands regardless.
        settle = window.setTimeout(() => setShown(value), 2300);
      },
      { threshold: 0.6 },
    );
    let settle = 0;
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, [value]);

  return (
    <span ref={ref} className="font-mono text-site-figure font-light text-site-ink tabular-nums">
      <span aria-hidden>
        {prefix}
        {shown.toFixed(decimals)}
        {suffix}
      </span>
      <span className="sr-only">
        {prefix}
        {value.toFixed(decimals)}
        {suffix}
      </span>
    </span>
  );
}

export function Problem() {
  return (
    <section className="flex w-full max-w-site flex-col items-center gap-11">
      <div className="flex flex-col items-center gap-2 text-center">
        <BracketLabel icon={Target}>{problem.eyebrow}</BracketLabel>
        <SectionTitle>{problem.title}</SectionTitle>
      </div>
      <ul className="grid w-full grid-cols-2 border-site-line desk:grid-cols-4">
        {problem.stats.map((stat) => (
          <li
            key={stat.title}
            className="group relative -mt-px -ml-px flex h-68 flex-col overflow-hidden border border-site-line bg-site-bg desk:h-90"
          >
            <img
              loading="lazy"
              src={stat.bg}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 ease-out group-hover:opacity-100"
            />
            <div className="relative flex h-full flex-col justify-between p-3 tab:p-5">
              <div className="flex flex-1 items-center justify-start pb-8 tab:justify-center">
                <Counter
                  value={stat.value}
                  decimals={stat.decimals}
                  prefix={stat.prefix}
                  suffix={stat.suffix}
                />
              </div>
              <div className="flex flex-col gap-1 group-hover:gap-2">
                <p className="text-site-body text-site-ink-2 transition-colors duration-300 group-hover:text-site-ink">
                  {stat.title}
                </p>
                <p className="text-site-small text-site-accent-ink desk:max-h-0 desk:overflow-hidden desk:opacity-0 desk:transition-[max-height,opacity] desk:duration-500 desk:ease-out desk:group-hover:max-h-24 desk:group-hover:opacity-100">
                  {stat.body}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
