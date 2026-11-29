// Notion: read a protocol page, write a run log page.

import type { RunRecord } from "@app/core/record";
import { env } from "../env";
import { blocksToText, type NotionBlock, notionId, runLogPlan, runLogTitle } from "./notion-format";

export class NotionUnavailable extends Error {}

const BASE = "https://api.notion.com/v1";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = env.notion.token;
  if (!token) throw new NotionUnavailable("Notion is not connected yet.");
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "notion-version": "2022-06-28",
      "content-type": "application/json",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 404)
    throw new NotionUnavailable("Notion cannot see that page. Share it with the integration.");
  if (!res.ok) throw new NotionUnavailable(`Notion answered ${res.status}.`);
  return (await res.json()) as T;
}

async function children(id: string, depth: number): Promise<NotionBlock[]> {
  const blocks: NotionBlock[] = [];
  let cursor: string | undefined;
  do {
    const page = await call<{ results: NotionBlock[]; next_cursor: string | null }>(
      `/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`,
    );
    blocks.push(...page.results);
    cursor = page.next_cursor ?? undefined;
  } while (cursor);
  if (depth < 2) {
    for (const block of blocks) {
      if (block.has_children && block.id) block.children = await children(block.id, depth + 1);
    }
  }
  return blocks;
}

type Parent = { type: string; page_id?: string; block_id?: string; database_id?: string };
type Page = {
  parent?: Parent;
  properties?: Record<string, { type: string; title?: { plain_text: string }[] }>;
};

/** How far up the tree a protocol may sit below the protocol root. */
const MAX_HOPS = 6;

function parentId(parent: Parent | undefined): { kind: "pages" | "blocks" | "databases"; id: string } | null {
  if (parent?.type === "page_id" && parent.page_id) return { kind: "pages", id: parent.page_id };
  if (parent?.type === "block_id" && parent.block_id) return { kind: "blocks", id: parent.block_id };
  if (parent?.type === "database_id" && parent.database_id)
    return { kind: "databases", id: parent.database_id };
  return null;
}

/**
 * The integration can see every page shared with it; the public route reads only the protocol root
 * and pages under it, so a page shared for the run log or anything else stays out of reach.
 */
async function assertUnderRoot(page: Page, id: string): Promise<void> {
  const root = env.notion.protocolRootId ? notionId(env.notion.protocolRootId) : null;
  if (!root) throw new NotionUnavailable("No Notion protocol page is set on the server.");
  if (id === root) return;
  let parent = parentId(page.parent);
  for (let hop = 0; hop < MAX_HOPS && parent; hop += 1) {
    if (parent.id.replace(/-/g, "") === root) return;
    const up = await call<{ parent?: Parent }>(`/${parent.kind}/${parent.id}`);
    parent = parentId(up.parent);
  }
  throw new NotionUnavailable("That page is outside the lab's protocol pages in Notion.");
}

export async function readProtocol(urlOrId: string): Promise<{ title: string; text: string }> {
  const id = notionId(urlOrId);
  if (!id) throw new NotionUnavailable("That is not a Notion page link.");
  const page = await call<Page>(`/pages/${id}`);
  await assertUnderRoot(page, id);
  const titleProp = Object.values(page.properties ?? {}).find((p) => p.type === "title");
  const title = titleProp?.title?.map((t) => t.plain_text).join("") || "Protocol";
  return { title, text: blocksToText(await children(id, 0)) };
}

export async function writeRunLog(run: RunRecord): Promise<{ url: string }> {
  const parent = env.notion.logParentId;
  if (!parent) throw new NotionUnavailable("No Notion page is set for run logs.");
  const plan = runLogPlan(run);
  const page = await call<{ id: string; url: string }>("/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: { page_id: notionId(parent) ?? parent },
      properties: { title: { title: [{ type: "text", text: { content: runLogTitle(run) } }] } },
      children: plan.page,
    }),
  });
  const append = (blockId: string, blocks: NotionBlock[]) =>
    call(`/blocks/${blockId}/children`, { method: "PATCH", body: JSON.stringify({ children: blocks }) });
  if (plan.moreRows.length > 0) {
    const top = await call<{ results: NotionBlock[] }>(`/blocks/${page.id}/children?page_size=10`);
    const table = top.results.find((b) => b.type === "table");
    if (!table?.id) throw new NotionUnavailable("The run log table could not be found to add its rows.");
    for (const rows of plan.moreRows) await append(table.id, rows);
  }
  for (const blocks of plan.tail) await append(page.id, blocks);
  return { url: page.url };
}
