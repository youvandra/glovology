// Landing copy and links, as written in the Framer design. Components only lay this out.

export const APP = "./#/";
export const SAMPLE_RUN = "./?sample=run#/";
export const GUARD_DEMO = "./?sample=guard#/";
export const GITHUB = "https://github.com/youvandra/glovology";
export const EVEN_G2 = "https://www.evenrealities.com";
const img = (name: string) => `./landing/${name}`;

export const nav = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "Evidence", href: "#evidence" },
  { label: "GitHub", href: GITHUB, external: true },
] as const;

export const hero = {
  eyebrow: "Built for Even Realities G2 at the lab bench",
  title: "Every Number on Your Lens, Checked Against",
  accent: "the Protocol",
  body: "Glovology puts each protocol step on Even Realities G2 glasses while your gloves stay on. Before the run starts, a number guard matches every volume, time, temperature and speed with the protocol sentence it came from.",
  visual: img("hero-visual.png"),
  notifications: [
    { icon: "scan", title: "250 µL matched to source", meta: "Step 2" },
    { icon: "microscope", title: "7 min blocked: not in source", meta: "Step 4" },
    { icon: "target", title: "Tap: centrifuge timer started", meta: "10 min" },
    { icon: "waves", title: "Voice note: pellet looked loose", meta: "Step 5" },
    { icon: "bars", title: "Note saved: used 210 µL", meta: "Step 6" },
    { icon: "thermometer", title: "Run log saved to Notion", meta: "Done" },
  ],
} as const;

export const worksWith = [
  { name: "Even Realities", src: img("logo-even.png"), width: 692, height: 70 },
  { name: "Notion", src: img("logo-notion.png"), width: 246, height: 70 },
] as const;

export const problem = {
  eyebrow: "The Problem",
  title: "One Wrong Number Costs the Whole Experiment",
  stats: [
    {
      prefix: "",
      value: 10,
      decimals: 0,
      suffix: "x",
      title: "Lysis Solution, Wrong Amount",
      body: "A plasmid prep made at 10 times the protocol amount gave no DNA (The Scientist)",
      bg: img("stat-bg-1.png"),
    },
    {
      prefix: "",
      value: 3.7,
      decimals: 1,
      suffix: "%",
      title: "Hand-Copied Numbers Wrong",
      body: "Hand-entered point-of-care results that were wrong, 260 of 6,930 (JAMIA 2019)",
      bg: img("stat-bg-2.png"),
    },
    {
      prefix: "",
      value: 0,
      decimals: 0,
      suffix: "/193",
      title: "Experiments Repeatable From the Paper",
      body: "Of 193 published cancer-biology experiments (Errington et al. 2021, eLife)",
      bg: img("stat-bg-3.png"),
    },
    {
      prefix: "$",
      value: 28,
      decimals: 0,
      suffix: "B",
      title: "Spent Yearly on Irreproducible Work",
      body: "US preclinical research that cannot be reproduced (Freedman et al. 2015, PLOS Biology)",
      bg: img("stat-bg-4.png"),
    },
  ],
} as const;

export const process = {
  eyebrow: "How It Works",
  title: "From Protocol Sheet to Lens in Four Steps",
  body: "Bring the protocol in at the desk, approve the checked steps, then run it at the bench with gloves on.",
  steps: [
    {
      tab: "Import",
      title: "Import the Protocol",
      body: "Paste a protocol or import a Notion page on the phone. A model splits it into short steps, and each step quotes the sentence it came from.",
      chip: "Plain text or a Notion page",
      image: img("process-1.png"),
      icon: "scan",
    },
    {
      tab: "Guard",
      title: "Run the Number Guard",
      body: "Every volume, time, temperature, speed and count in a step is matched with its source sentence. A number missing from the source blocks the step.",
      chip: "Blocked steps cannot start a run",
      image: img("process-2.png"),
      icon: "selection",
    },
    {
      tab: "Review",
      title: "Review and Approve",
      body: "Edit a blocked step and it is checked again on the spot. Flagged steps, such as a count the step leaves out, need a tick.",
      chip: "Re-checked on every edit",
      image: img("process-3.png"),
      icon: "microscope",
    },
    {
      tab: "Run",
      title: "Run It at the Bench",
      body: "A tap moves to the next step, checks off a tube or reagent, or starts the step's timer. A double tap undoes. A hold records a voice note. Step times and notes form the run record.",
      chip: "Three gestures, record to Notion",
      image: img("process-4.png"),
      icon: "checks",
    },
  ],
} as const;

export const features = {
  eyebrow: "Features",
  title: "Built for the Bench, Checked at the Desk",
  items: [
    {
      tab: "Number Guard",
      title: "Every Number on the Lens Comes From the Protocol",
      points: [
        "On 20 public protocols, 0 of 807 deliberately corrupted numbers reached the lens",
        "Master mix totals for N samples computed exactly by the app, never by the model",
      ],
      chipsTitle: "Units it reads",
      chips: ["µL, mL, L", "s, min, h", "°C, rpm, × g", "mM, µM, %"],
      bg: img("feature-1-bg.png"),
      visual: "check",
    },
    {
      tab: "Hands-Free Run",
      title: "Run the Protocol With Your Gloves On",
      points: [
        "Tap for the next step, or check off the next tube or reagent",
        "Double tap to undo, hold to speak a note into the step",
      ],
      chipsTitle: "Controls",
      chips: ["Tap", "Double tap", "Hold", "Menu: End Run"],
      bg: img("feature-2-bg.png"),
      visual: "timers",
    },
    {
      tab: "Timers",
      title: "Timers That Start With One Tap",
      points: [
        "On a timed step the first tap starts the protocol's own duration, the next tap moves on",
        "Running timers count down on the lens footer while you work the next steps",
      ],
      chipsTitle: "Timers",
      chips: ["Tap to start", "Duration from the protocol", "Up to 3 on the lens", "DONE when it ends"],
      bg: img("feature-3-bg.png"),
      visual: "timer",
    },
    {
      tab: "Run Record",
      title: "A Record of the Run, Written While You Work",
      points: ["Start and end time for every step", "Deviation notes kept with the step they were taken at"],
      chipsTitle: "Record holds",
      chips: ["Step times", "Deviation notes", "Tubes checked off", "Voice notes"],
      bg: img("feature-4-bg.png"),
      visual: "record",
    },
  ],
} as const;

export const builder = {
  title: "Who Builds Glovology",
  body: "An independent build for the Even Realities Heads Up hackathon, 2026. The code is open on GitHub.",
  label: "Builder",
  caption: "One builder, open source",
  name: "Youvandra Febrial",
  role: "Builder",
  photo: img("builder.jpg"),
  profile: "https://github.com/youvandra",
} as const;

export const evidence = {
  eyebrow: "Evidence",
  title: "The Problem, With Sources",
  items: [
    {
      text: "A lysis solution made at 10 times the protocol amount gave no DNA",
      href: "https://www.the-scientist.com/a-miscalculated-step-71962",
      cover: img("evidence-scientist.jpg"),
      alt: "The Scientist article: A Miscalculated Step",
      tilt: 2,
    },
    {
      text: "260 of 6,930 hand-entered clinical results were wrong, 3.7%",
      href: "https://pubmed.ncbi.nlm.nih.gov/30649499/",
      cover: img("evidence-pubmed.jpg"),
      alt: "PubMed abstract: Measuring the rate of manual transcription error in outpatient point-of-care testing",
      tilt: -2,
    },
    {
      text: "None of 193 cancer-biology experiments could be repeated from the paper alone",
      href: "https://elifesciences.org/articles/67995",
      cover: img("evidence-elife.jpg"),
      alt: "eLife article: Reproducibility in Cancer Biology",
      tilt: 2,
    },
  ],
} as const;

// Lab photos from Wikimedia Commons, turned into two-tone halftones for the page.
export const labs = {
  eyebrow: "Where It Fits",
  title: "Built for Wet-Lab Benches",
  items: [
    {
      tab: "Mol Bio",
      title: "Molecular Biology",
      body: "Minipreps, PCR setup and digests, where one volume or MgCl2 concentration decides the result.",
      image: img("lab-molbio.png"),
      alt: "Pipette tip boxes on a lab bench",
      credit: {
        author: "Gannu03",
        license: "CC BY-SA 4.0",
        href: "https://commons.wikimedia.org/wiki/File:Disposable_Pipette_Tips_in_Laboratory_Tip_Boxes.jpg",
      },
    },
    {
      tab: "Cell Culture",
      title: "Cell Culture",
      body: "Media prep and passaging at the hood, timed steps done with gloves on.",
      image: img("lab-cell.png"),
      alt: "A biosafety cabinet for cell culture",
      credit: {
        author: "Darja Lavogina",
        license: "CC BY-SA 4.0",
        href: "https://commons.wikimedia.org/wiki/File:Laminaar_TYKI_DL20221105.jpg",
      },
    },
    {
      tab: "Chemistry",
      title: "Chemistry",
      body: "Dilutions, weighing and reaction times read from a protocol across the bench.",
      image: img("lab-chem.png"),
      alt: "Test tubes and flasks on a chemistry bench",
      credit: {
        author: "Belikov Maxim",
        license: "CC BY 4.0",
        href: "https://commons.wikimedia.org/wiki/File:Equipment_and_glassware.jpg",
      },
    },
    {
      tab: "Micro",
      title: "Microbiology",
      body: "Plating and incubation across many plates, each with its own time and temperature.",
      image: img("lab-micro.png"),
      alt: "Gloved hands streaking an agar plate in a hood",
      credit: {
        author: "Ashley Thum, US Air Force",
        license: "Public domain",
        href: "https://commons.wikimedia.org/wiki/File:Medical_laboratory,_Where_science,_medicine_converge_140417-F-FM358-007.jpg",
      },
    },
    {
      tab: "Clinical",
      title: "Clinical Lab",
      body: "Sample prep where hand-copied numbers go wrong nearly 4 times in 100.",
      image: img("lab-clinical.png"),
      alt: "Blood sample tubes in a medical lab",
      credit: {
        author: "Frankincense Diala",
        license: "CC0",
        href: "https://commons.wikimedia.org/wiki/File:Laboratory_Test_Tubes;_from_a_medical_laboratory_in_Abuja,_Nigeria.jpg",
      },
    },
  ],
} as const;

export const cta = {
  eyebrow: "Try It",
  title: "Run Your Next Protocol Hands-Free",
  note: "The number guard, the run state and the Even Hub renderer are open source on GitHub.",
  visual: img("cta-visual.png"),
} as const;

export const footer = {
  tagline: "Hands-free protocol runs, every number checked against the source.",
  columns: [
    {
      title: "Product",
      links: [
        { label: "How It Works", href: "#how-it-works" },
        { label: "Features", href: "#features" },
        { label: "Evidence", href: "#evidence" },
      ],
    },
    {
      title: "Project",
      links: [
        { label: "Source Code", href: GITHUB },
        { label: "Even Realities G2", href: EVEN_G2 },
        { label: "Open the App", href: APP },
        { label: "Try the Sample Run", href: SAMPLE_RUN },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Privacy Policy", href: "#/privacy" },
        { label: "Terms of Use", href: "#/terms" },
      ],
    },
  ],
  copyright: "© 2026 Glovology.",
  credit: { label: "Created by", name: "Komal", avatar: img("credit-avatar.jpg") },
  bg: img("footer-bg.png"),
  bgMobile: img("footer-bg-mobile.png"),
} as const;
