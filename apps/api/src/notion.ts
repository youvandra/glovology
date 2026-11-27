// Notion: read a protocol page, write a run log page.

import type { Run } from "@app/core/runner";
import { env } from "./env";
import { blocksToText, type NotionBlock, notionId, runLogBlocks, runLogTitle } from "./notion-format";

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

export async function readProtocol(urlOrId: string): Promise<{ title: string; text: string }> {
  const id = notionId(urlOrId);
  if (!id) throw new NotionUnavailable("That is not a Notion page link.");
  const page = await call<{
    properties?: Record<string, { type: string; title?: { plain_text: string }[] }>;
  }>(`/pages/${id}`);
  const titleProp = Object.values(page.properties ?? {}).find((p) => p.type === "title");
  const title = titleProp?.title?.map((t) => t.plain_text).join("") || "Protocol";
  return { title, text: blocksToText(await children(id, 0)) };
}

export async function writeRunLog(run: Run): Promise<{ url: string }> {
  const parent = env.notion.logParentId;
  if (!parent) throw new NotionUnavailable("No Notion page is set for run logs.");
  const page = await call<{ url: string }>("/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: { page_id: notionId(parent) ?? parent },
      properties: { title: { title: [{ type: "text", text: { content: runLogTitle(run) } }] } },
      children: runLogBlocks(run),
    }),
  });
  return { url: page.url };
}
