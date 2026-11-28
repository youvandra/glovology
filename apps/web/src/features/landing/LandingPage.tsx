// The public landing page, built from the Framer design "Atomis copy" (dark system in the lens green).
// Copy lives in content.ts; each section is in sections/.

import { useEffect } from "react";
import { Cta, Footer } from "./sections/Closing";
import { Features } from "./sections/Features";
import { Hero, WorksWith } from "./sections/Hero";
import { Nav } from "./sections/Nav";
import { Builder, Evidence, Labs } from "./sections/People";
import { Problem } from "./sections/Problem";
import { Process } from "./sections/Process";

export function LandingPage() {
  // Section links are in-page anchors; the hash router owns the URL hash, so scroll by hand.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      const id = link?.getAttribute("href")?.slice(1);
      if (!id || id.startsWith("/")) return;
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ block: "start" });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <div className="site min-h-dvh">
      <Nav />
      <main className="flex flex-col items-center gap-20 pt-19 tab:gap-35">
        <div className="flex w-full flex-col items-center gap-20 px-4 tab:gap-35 tab:px-5">
          <Hero />
          <WorksWith />
          <Problem />
          <Process />
          <Features />
        </div>
        <Builder />
        <div className="flex w-full flex-col items-center gap-20 px-4 tab:gap-35 tab:px-5">
          <Evidence />
          <Labs />
          <Cta />
        </div>
      </main>
      <Footer />
    </div>
  );
}
