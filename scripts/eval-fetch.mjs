// Fetches the eval protocols from OpenWetWare (CC BY-SA 3.0) and stores the procedure text in
// eval/protocols/, with the page revision for each in eval/protocols/SOURCES.md.
// Run: node scripts/eval-fetch.mjs

import { mkdir, writeFile } from "node:fs/promises";

const API = "https://openwetware.org/mediawiki/api.php";
const OUT = new URL("../eval/protocols/", import.meta.url);

export const TITLES = [
  "Miniprep/Qiagen kit",
  "Miniprep/GET buffer",
  "Agarose gel electrophoresis",
  "Transforming chemically competent cells",
  "Preparing chemically competent cells",
  "DNA ligation",
  "Knight:Restriction Digest",
  "Protein blot (Western)",
  "Ethanol precipitation of nucleic acids",
  "Phenol/chloroform extraction",
  "Fong:Bradford protein assay",
  "Knight:Colony PCR",
  "McClean: Glycerol stocks (yeast)",
  "Endy:Pouring LB plates from prepped media",
  "PCR",
  "RNA extraction using trizol/tri",
  "Electrocompetent cells",
  "Knight:Annealing and primer extension with Taq polymerase",
  "McClean:Yeast Transformation",
  "Jacobs:Protocol Protein Gel Staining Using Coomassie Blue Protein Stain",
];

const ENTITIES = {
  "&mu;": "µ",
  "&micro;": "µ",
  "&deg;": "°",
  "&alpha;": "α",
  "&beta;": "β",
  "&times;": "×",
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&plusmn;": "±",
  "&ndash;": "–",
  "&mdash;": "—",
};

const STOP =
  /^(notes?|references?|see also|biocoder.*|contact|discussion|text output|source code|critical steps|troubleshooting)$/i;
const START = /^(protocol|procedure|method|methods|steps|protocol steps)$/i;

/** The procedure sections when the page names one, else everything above the notes. */
function procedure(wikitext) {
  const lines = wikitext.split("\n");
  const picked = [];
  let inStart = false;
  let sawStart = false;
  let stopped = false;
  const all = [];
  for (const line of lines) {
    const heading = line.match(/^=+\s*(.*?)\s*=+\s*$/);
    if (heading) {
      const name = heading[1].replace(/'''?/g, "").trim();
      if (STOP.test(name)) {
        inStart = false;
        stopped = true;
        continue;
      }
      if (START.test(name)) {
        inStart = true;
        sawStart = true;
        continue;
      }
      if (!stopped) all.push(name);
      if (inStart) picked.push(name);
      continue;
    }
    if (inStart) picked.push(line);
    if (!stopped) all.push(line);
  }
  return (sawStart ? picked : all).join("\n");
}

function clean(text) {
  let s = text;
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "");
  s = s.replace(/\{\{[^{}]*\}\}/g, "");
  s = s.replace(/\[\[(?:File|Image|Category|Media):[^\]]*\]\]/gi, "");
  s = s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1").replace(/\[\[([^\]]*)\]\]/g, "$1");
  s = s.replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1").replace(/\[https?:\/\/\S+\]/g, "");
  s = s.replace(/<br\s*\/?>/gi, " ");
  s = s.replace(/<sup>([^<]*)<\/sup>/gi, "^$1").replace(/<sub>([^<]*)<\/sub>/gi, "$1");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/&[a-z]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? " ");
  s = s.replace(/'''?/g, "");
  s = s.replace(/^\{\|.*$|^\|\}.*$|^\|-.*$/gm, "");
  s = s.replace(/^[|!]\s*/gm, "");
  // Numbered lists keep their numbers, so the splitter sees "1." the way people write it.
  const out = [];
  const counters = [];
  for (const raw of s.split("\n")) {
    const line = raw.trimEnd();
    const list = line.match(/^([#*:;]+)\s*(.*)$/);
    if (!list) {
      counters.length = 0;
      if (line.trim() !== "") out.push(line.trim());
      continue;
    }
    const marks = list[1];
    const depth = marks.length - 1;
    const body = list[2].trim();
    if (body === "") continue;
    counters.length = depth + 1;
    if (marks.endsWith("#")) {
      counters[depth] = (counters[depth] ?? 0) + 1;
      out.push(`${"  ".repeat(depth)}${counters[depth]}. ${body}`);
    } else {
      out.push(`${"  ".repeat(depth)}- ${body}`);
    }
  }
  return out
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const slug = (title) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

async function fetchPage(title) {
  const url = new URL(API);
  url.search = new URLSearchParams({
    action: "query",
    prop: "revisions",
    rvprop: "content|ids|timestamp",
    rvslots: "main",
    titles: title,
    redirects: "1",
    format: "json",
    formatversion: "2",
  }).toString();
  const res = await fetch(url, { headers: { "user-agent": "glovology-eval/0.1" } });
  if (!res.ok) throw new Error(`${title}: HTTP ${res.status}`);
  const page = (await res.json()).query.pages[0];
  const rev = page.revisions?.[0];
  if (!rev) throw new Error(`${title}: no revision`);
  return { title: page.title, revid: rev.revid, timestamp: rev.timestamp, text: rev.slots.main.content };
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const rows = [];
  for (const [i, title] of TITLES.entries()) {
    const page = await fetchPage(title);
    const name = `${String(i + 1).padStart(2, "0")}-${slug(page.title)}.txt`;
    const body = clean(procedure(page.text));
    await writeFile(new URL(name, OUT), `${body}\n`);
    const link = `https://openwetware.org/w/index.php?title=${encodeURIComponent(page.title.replace(/ /g, "_"))}&oldid=${page.revid}`;
    rows.push(`| ${name} | [${page.title}](${link}) | ${page.revid} | ${page.timestamp.slice(0, 10)} |`);
    console.log(`${name}  ${body.length} chars`);
  }
  const sources = [
    "# Eval protocols",
    "",
    "Procedure sections of 20 OpenWetWare protocol pages, converted from wikitext to plain text by",
    "`scripts/eval-fetch.mjs` (markup, links and notes sections removed; wording and numbers unchanged).",
    "",
    "Source: OpenWetWare contributors, licensed under",
    "[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). These files are shared under the",
    "same license. Each row links the exact page revision used.",
    "",
    "| File | Page | Revision | Edited |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
  ];
  await writeFile(new URL("SOURCES.md", OUT), sources.join("\n"));
}

await main();
