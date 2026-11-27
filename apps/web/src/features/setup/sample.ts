// A sample protocol so a first run needs nothing from the user. Written for Glovology in the
// common alkaline-lysis miniprep shape; every quantity is one the guard can check.

export const SAMPLE_PROTOCOL = {
  title: "Plasmid miniprep",
  text: [
    "1. Pellet 3 mL of overnight culture at 8000 rpm for 3 min.",
    "2. Resuspend the pellet in 250 µL resuspension buffer.",
    "3. Add 250 µL lysis buffer and invert 6 times.",
    "4. Incubate at room temperature for 4 min.",
    "5. Add 350 µL neutralization buffer and invert 6 times.",
    "6. Centrifuge at 13000 rpm for 10 min.",
    "7. Load the supernatant onto a spin column and centrifuge for 1 min.",
    "8. Add 500 µL wash buffer and centrifuge for 1 min.",
    "9. Centrifuge the empty column for 1 min to dry it.",
    "10. Add 50 µL elution buffer, wait 1 min, then centrifuge for 1 min.",
  ].join("\n"),
};

/**
 * `?sample` in the page URL loads the sample at startup, and `?sample=run` also starts the run
 * when every step passed the guard on its own (nothing flagged, nothing blocked). Used to open the
 * Even Hub simulator straight into a run, since its webview cannot be clicked from a script.
 */
export function sampleRequest(search: string): "load" | "run" | null {
  const value = new URLSearchParams(search).get("sample");
  if (value === null) return null;
  return value === "run" ? "run" : "load";
}
