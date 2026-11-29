// Finds lab quantities (volume, duration, temperature, speed, mass, concentration) in free text.
// The guard compares these against the source protocol, so extraction must be deterministic and
// must keep the number exactly as written.

export type QuantityKind =
  | "volume"
  | "duration"
  | "temperature"
  | "speed"
  | "force"
  | "mass"
  | "concentration"
  | "factor";

export type Quantity = {
  /** Number as written, with a decimal comma turned into a dot. Ranges keep both ends: "5..10". */
  value: string;
  /** Canonical unit, so "uL", "µl" and "microliters" compare equal. */
  unit: string;
  kind: QuantityKind;
  /** Exact slice of the input, for display and for pointing at the source. */
  raw: string;
  start: number;
};

/** `glued`: the unit only counts when it touches the number ("4C" is a temperature, "4 C" is not). */
type UnitDef = { unit: string; kind: QuantityKind; spellings: string[]; glued?: boolean };

const MICRO = "(?:µ|μ|u)";

const UNITS: UnitDef[] = [
  { unit: "nL", kind: "volume", spellings: ["nl", "nL", "nanoliters?", "nanolitres?"] },
  {
    unit: "µL",
    kind: "volume",
    spellings: [`${MICRO}l`, `${MICRO}L`, "microliters?", "microlitres?"],
  },
  { unit: "mL", kind: "volume", spellings: ["ml", "mL", "milliliters?", "millilitres?"] },
  { unit: "L", kind: "volume", spellings: ["L", "liters?", "litres?"] },
  { unit: "s", kind: "duration", spellings: ["s", "sec", "secs", "seconds?"] },
  { unit: "min", kind: "duration", spellings: ["min", "mins", "minutes?"] },
  { unit: "h", kind: "duration", spellings: ["h", "hr", "hrs", "hours?"] },
  { unit: "day", kind: "duration", spellings: ["days?"] },
  {
    unit: "°C",
    kind: "temperature",
    spellings: [
      "°\\s?C",
      "º\\s?C",
      "˚\\s?C",
      "degrees?\\s+C(?:elsius)?",
      "deg\\s?C",
      // Plain-text spellings from protocols typed without the degree sign: "42^oC", "37 oC".
      "\\^\\s?o\\s?C",
      "o\\s?C",
    ],
  },
  { unit: "°F", kind: "temperature", spellings: ["°\\s?F", "º\\s?F", "degrees?\\s+F(?:ahrenheit)?"] },
  // A bare degree sign or "degrees" with no scale is Celsius in a bench protocol: "-80°", "-80 degrees".
  { unit: "°C", kind: "temperature", spellings: ["°", "º", "degrees?"] },
  { unit: "°C", kind: "temperature", spellings: ["C"], glued: true },
  { unit: "rpm", kind: "speed", spellings: ["rpm", "RPM"] },
  { unit: "×g", kind: "force", spellings: ["[x×]\\s?g", "g-force", "rcf", "RCF"] },
  { unit: "ng", kind: "mass", spellings: ["ng"] },
  { unit: "µg", kind: "mass", spellings: [`${MICRO}g`] },
  { unit: "mg", kind: "mass", spellings: ["mg"] },
  { unit: "g", kind: "mass", spellings: ["g", "grams?"] },
  { unit: "nM", kind: "concentration", spellings: ["nM"] },
  { unit: "µM", kind: "concentration", spellings: [`${MICRO}M`] },
  { unit: "mM", kind: "concentration", spellings: ["mM"] },
  { unit: "M", kind: "concentration", spellings: ["M"] },
  { unit: "%", kind: "concentration", spellings: ["%"] },
  { unit: "×", kind: "factor", spellings: ["[x×]"] },
];

const NUMBER = "\\d+(?:[.,]\\d+)?";
const RANGE_JOIN = "\\s*(?:-|–|—|to)\\s*";

const lookup = new Map<string, UnitDef>();
const alternatives: string[] = [];
UNITS.forEach((def, i) => {
  const group = `u${i}`;
  lookup.set(group, def);
  alternatives.push(`(?<${group}>${def.spellings.join("|")})`);
});

// Unit must not run into another letter ("5 mice" is not "5 m"), and a factor "x" must not be the
// start of "x g", which the force unit already claims because it is listed first.
// A leading minus is read only for temperatures ("-80 °C"); elsewhere it is a dash or a range join.
const PATTERN = new RegExp(
  `(?<![\\w.])(?<neg>[-−])?(?<lo>${NUMBER})(?:${RANGE_JOIN}(?<neg2>[-−])?(?<hi>${NUMBER}))?(?<gap>\\s?)(?:${alternatives.join("|")})(?![A-Za-zµμ])`,
  "g",
);

const ANY_NUMBER = new RegExp(`(?<![\\w.])${NUMBER}(?![\\w])`, "g");

// Range ends are joined with "..", so a negative end ("-20..-80") stays readable.
const RANGE_SEP = "..";

/** Both ends of a range value, or the one number. */
export function rangeEnds(value: string): string[] {
  return value.split(RANGE_SEP);
}

/** "12,000" is a thousands separator; "0,5" and "0,500" are decimal commas (no number starts with 0). */
function normalizeNumber(n: string): string {
  if (/^[1-9]\d{0,2},\d{3}$/.test(n)) return n.replace(",", "");
  return n.replace(",", ".");
}

export function extractQuantities(text: string): Quantity[] {
  const found: Quantity[] = [];
  for (const match of text.matchAll(PATTERN)) {
    const groups = match.groups ?? {};
    const unitGroup = Object.keys(groups).find((k) => k.startsWith("u") && groups[k] !== undefined);
    const def = unitGroup ? lookup.get(unitGroup) : undefined;
    if (!def || groups.lo === undefined) continue;
    if (def.glued && groups.gap) continue;
    const signed = def.kind === "temperature";
    const lo = (signed && groups.neg ? "-" : "") + normalizeNumber(groups.lo);
    const hi =
      groups.hi !== undefined ? (signed && groups.neg2 ? "-" : "") + normalizeNumber(groups.hi) : undefined;
    // An unsigned quantity does not own the minus in front of it.
    const skip = groups.neg && !signed ? groups.neg.length : 0;
    found.push({
      value: hi === undefined ? lo : `${lo}${RANGE_SEP}${hi}`,
      unit: def.unit,
      kind: def.kind,
      raw: match[0].slice(skip),
      start: (match.index ?? 0) + skip,
    });
  }
  return found;
}

/** Every number in the text, as written (decimal comma turned into a dot). */
export function extractNumbers(text: string): string[] {
  return [...text.matchAll(ANY_NUMBER)].map((m) => normalizeNumber(m[0]));
}

/** "1.0" and "1", "0.50" and "0.5" are the same number; ranges compare end by end. */
export function numberKey(value: string): string {
  return rangeEnds(value)
    .map((end) => {
      const n = Number.parseFloat(end);
      return Number.isFinite(n) ? String(n) : end;
    })
    .join(RANGE_SEP);
}

export function sameQuantity(a: Quantity, b: Quantity): boolean {
  return numberKey(a.value) === numberKey(b.value) && a.unit === b.unit;
}

// Spelled numbers a step may use for a digit in the source, or the other way round. "one" and
// "once" are left out: "each one" and "once the pellet dries" are not counts.
const NUMBER_WORDS: Record<string, string> = {
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  thirteen: "13",
  fourteen: "14",
  fifteen: "15",
  sixteen: "16",
  seventeen: "17",
  eighteen: "18",
  nineteen: "19",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  sixty: "60",
  ninety: "90",
  hundred: "100",
  twice: "2 times",
  thrice: "3 times",
  dozen: "12",
  half: "0.5",
};
const NUMBER_WORD = new RegExp(`\\b(?:an?\\s+)?(${Object.keys(NUMBER_WORDS).join("|")})\\b`, "gi");

/** Writes spelled numbers as digits so "invert ten times" is checked like "invert 10 times". */
export function wordsToDigits(text: string): string {
  return text.replace(NUMBER_WORD, (_, word: string) => NUMBER_WORDS[word.toLowerCase()] ?? word);
}

const SECONDS: Record<string, number> = { s: 1, min: 60, h: 3600, day: 86_400 };

/**
 * Timer length in seconds for a duration. A range uses its lower end, so the alert comes early
 * rather than late. Returns null for anything that is not a duration.
 */
export function durationSeconds(q: Quantity): number | null {
  const factor = SECONDS[q.unit];
  if (q.kind !== "duration" || factor === undefined) return null;
  const lo = Number.parseFloat(rangeEnds(q.value)[0] ?? "");
  return Number.isFinite(lo) ? Math.round(lo * factor) : null;
}
