// Pure conversions between Notion blocks and Glovology data. No network here, so it is tested.

import {
  markSummary,
  marksForVisit,
  notesForVisit,
  type RunRecord,
  samplesText,
  scaleText,
  takesForVisit,
} from "@app/core/record";
import { formatClock } from "@app/core/runner";

/** Notion takes at most 100 children per request, for a page and for a table alike. */
export const NOTION_BATCH = 100;

type RichText = { plain_text?: string };
export type NotionBlock = {
  type: string;
  has_children?: boolean;
  id?: string;
  children?: NotionBlock[];
} & Record<string, unknown>;

function plain(block: NotionBlock): string {
  const body = block[block.type] as { rich_text?: RichText[] } | undefined;
  return (body?.rich_text ?? []).map((t) => t.plain_text ?? "").join("");
}

/** Flattens a protocol page to text; numbered items keep their numbers for the splitter. */
export function blocksToText(blocks: NotionBlock[], depth = 0): string {
  const lines: string[] = [];
  let number = 0;
  for (const block of blocks) {
    const text = plain(block);
    const indent = "  ".repeat(depth);
    if (block.type === "numbered_list_item") {
      number += 1;
      lines.push(`${indent}${number}. ${text}`);
    } else {
      number = 0;
      if (block.type === "bulleted_list_item" || block.type === "to_do") lines.push(`${indent}- ${text}`);
      else if (text !== "") lines.push(`${indent}${text}`);
    }
    if (block.children?.length) lines.push(blocksToText(block.children, depth + 1));
  }
  return lines.filter((l) => l.trim() !== "").join("\n");
}

const text = (content: string) => [{ type: "text", text: { content: content.slice(0, 2000) } }];

function time(ms: number | null): string {
  if (ms === null) return "";
  return new Date(ms).toISOString().slice(11, 19);
}

export type RunLogPlan = {
  /** Sent with the page: the summary and a table holding the header and the first rows. */
  page: NotionBlock[];
  /** Rows past the first batch, appended to the table in batches. */
  moreRows: NotionBlock[][];
  /** The approved protocol under the table, appended to the page in batches. */
  tail: NotionBlock[][];
};

export function chunks<T>(items: readonly T[], size = NOTION_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** One table row per step visit, deviations attached to the step they were spoken at. */
export function runLogPlan(run: RunRecord): RunLogPlan {
  const header = ["#", "Step", "Started (UTC)", "Ended (UTC)", "Time", "Notes"];
  const rows = run.visits.map((visit) => {
    const step = run.steps[visit.stepIndex];
    const marks = markSummary(marksForVisit(run, visit), step?.scale, run.samples ?? 1);
    const notes = [marks, ...takesForVisit(run, visit), ...notesForVisit(run, visit).map((n) => n.text)]
      .filter(Boolean)
      .join("; ");
    const spent = visit.leftAt === null ? "" : formatClock(visit.leftAt - visit.enteredAt);
    return [
      String(visit.stepIndex + 1),
      step?.text ?? "",
      time(visit.enteredAt),
      time(visit.leftAt),
      spent,
      notes,
    ];
  });
  const tableRow = (cells: string[]) => ({
    type: "table_row",
    table_row: { cells: cells.map((c) => text(c)) },
  });
  const allRows = [tableRow(header), ...rows.map(tableRow)];
  const started = new Date(run.startedAt).toISOString().replace("T", " ").slice(0, 16);
  const total = run.endedAt === null ? "in progress" : formatClock(run.endedAt - run.startedAt);
  const protocol: NotionBlock[] = [
    { type: "heading_3", heading_3: { rich_text: text("Approved protocol") } },
    ...run.steps.map((s, i) => {
      const scale = scaleText(s, run.samples ?? 1, i);
      return {
        type: "numbered_list_item",
        numbered_list_item: {
          rich_text: text(`${s.text}${scale ? `  [${scale}]` : ""}  (source: ${s.source})`),
        },
      };
    }),
  ];
  return {
    page: [
      {
        type: "paragraph",
        paragraph: {
          rich_text: text(
            `Run started ${started} UTC. ${samplesText(run)}Total time ${total}. ${run.notes.length} deviation notes.`,
          ),
        },
      },
      {
        type: "table",
        table: {
          table_width: header.length,
          has_column_header: true,
          has_row_header: false,
          children: allRows.slice(0, NOTION_BATCH),
        },
      },
    ],
    moreRows: chunks(allRows.slice(NOTION_BATCH)),
    tail: chunks(protocol),
  };
}

export function runLogTitle(run: Pick<RunRecord, "protocolTitle" | "startedAt">): string {
  const day = new Date(run.startedAt).toISOString().slice(0, 16).replace("T", " ");
  return `${run.protocolTitle} - run ${day}`;
}

/** Accepts a Notion URL or a bare id and returns the 32-character id. */
export function notionId(input: string): string | null {
  const match = input.replace(/-/g, "").match(/[0-9a-f]{32}(?![0-9a-f])/i);
  return match ? match[0].toLowerCase() : null;
}
