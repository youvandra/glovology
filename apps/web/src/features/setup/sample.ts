// A sample protocol so a first run needs nothing from the user. Written for Glovology in the
// common alkaline-lysis miniprep shape; every quantity is one the guard can check.

export const SAMPLE_PROTOCOL = {
  title: "Plasmid miniprep",
  text: [
    "1. Pellet 3 mL of overnight culture at 8000 rpm for 3 min.",
    "2. Resuspend the pellet in 250 µL resuspension buffer.",
    "3. Add 250 µL lysis buffer to each tube and invert 6 times.",
    "4. Incubate at room temperature for 4 min.",
    "5. Add 350 µL neutralization buffer and invert 6 times.",
    "6. Centrifuge at 13000 rpm for 10 min.",
    "7. Load the supernatant onto a spin column and centrifuge for 1 min.",
    "8. Add 500 µL wash buffer and centrifuge for 1 min.",
    "9. Centrifuge the empty column for 1 min to dry it.",
    "10. Add 50 µL elution buffer to each column, wait 1 min, then centrifuge for 1 min.",
  ].join("\n"),
};

/** A PCR setup, where one master mix is pipetted once for every reaction. */
export const PCR_PROTOCOL = {
  title: "PCR setup",
  text: [
    "1. Thaw the reagents on ice and spin them down.",
    "2. Make a master mix with, per reaction, 10 µL 5x reaction buffer, 1 µL 10 mM dNTPs, 2.5 µL forward primer, 2.5 µL reverse primer, 0.5 µL polymerase and 31.5 µL water.",
    "3. Pipette 48 µL master mix into each PCR tube.",
    "4. Add 2 µL template DNA to each tube and mix gently.",
    "5. Spin the tubes down for 10 s.",
    "6. Run the cycler: 98 °C for 30 s, then 30 cycles of 98 °C for 10 s, 60 °C for 20 s and 72 °C for 30 s.",
  ].join("\n"),
};

const SAMPLES = { miniprep: SAMPLE_PROTOCOL, pcr: PCR_PROTOCOL } as const;

export type SampleRequest = {
  open: "load" | "run";
  protocol: { title: string; text: string };
  /** Samples to run for, from `n`; 1 when absent. */
  samples: number;
};

/**
 * `?sample` in the page URL loads the sample at startup, and `?sample=run` also starts the run
 * when every step passed the guard on its own (nothing flagged, nothing blocked). `?sample=pcr` and
 * `?sample=pcr-run` do the same with the PCR setup, and `n=8` runs for 8 samples with the suggested
 * repeat for each step. Used to open the Even Hub simulator straight into a run, since its webview
 * cannot be clicked from a script.
 */
export function sampleRequest(search: string): SampleRequest | null {
  const params = new URLSearchParams(search);
  const value = params.get("sample");
  if (value === null) return null;
  const [name, open] = value.split("-");
  const run = value === "run" || open === "run";
  const protocol = name === "pcr" ? SAMPLES.pcr : SAMPLES.miniprep;
  const n = Number.parseInt(params.get("n") ?? "1", 10);
  return { open: run ? "run" : "load", protocol, samples: Number.isFinite(n) && n > 1 ? Math.min(n, 96) : 1 };
}
