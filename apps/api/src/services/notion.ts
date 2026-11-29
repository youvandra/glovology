// Notion: read a protocol page, write a run log page. Each call runs either with the user's own
// connection (a token from "Connect Notion", which reaches only the pages they picked) or with the
// lab server's single token, which reaches only the protocol root and the log page it names.

import type { RunRecord } from "@app/core/record";
import { env } from "../env";
import { blocksToText, type NotionBlock, notionId, runLogPlan, runLogTitle } from "./notion-format";

export class NotionUnavailable extends Error {}

const BASE = "https://api.notion.com/v1";

/** A user's own connection, or undefined for the lab server's token. */
export type NotionAuth = { token: string } | undefined;

async function call<T>(auth: NotionAuth, path: string, init?: RequestInit): Promise<T> {
  const token = auth?.token ?? env.notion.token;
  if (!token) throw new NotionUnavailable("Connect Notion in Setup first.");
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "notion-version": "2022-06-28",
      "content-type": "application/json",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 401)
    throw new NotionUnavailable("Notion no longer accepts this connection. Connect Notion again in Setup.");
  if (res.status === 404)
    throw new NotionUnavailable("Notion cannot see that page. Add it to Glovology's pages in Notion.");
  if (!res.ok) throw new NotionUnavailable(`Notion answered ${res.status}.`);
  return (await res.json()) as T;
}

async function children(auth: NotionAuth, id: string, depth: number): Promise<NotionBlock[]> {
  const blocks: NotionBlock[] = [];
  let cursor: string | undefined;
  do {
    const page = await call<{ results: NotionBlock[]; next_cursor: string | null }>(
      auth,
      `/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`,
    );
    blocks.push(...page.results);
    cursor = page.next_cursor ?? undefined;
  } while (cursor);
  if (depth < 2) {
    for (const block of blocks) {
      if (block.has_children && block.id) block.children = await children(auth, block.id, depth + 1);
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
    const up = await call<{ parent?: Parent }>(undefined, `/${parent.kind}/${parent.id}`);
    parent = parentId(up.parent);
  }
  throw new NotionUnavailable("That page is outside the lab's protocol pages in Notion.");
}

/**
 * With a user's connection Notion itself limits the token to the pages the user picked, so any of
 * them may be read. With the lab token only pages under the protocol root may.
 */
export async function readProtocol(
  urlOrId: string,
  auth?: NotionAuth,
): Promise<{ title: string; text: string }> {
  const id = notionId(urlOrId);
  if (!id) throw new NotionUnavailable("That is not a Notion page link.");
  const page = await call<Page>(auth, `/pages/${id}`);
  if (!auth) await assertUnderRoot(page, id);
  const titleProp = Object.values(page.properties ?? {}).find((p) => p.type === "title");
  const title = titleProp?.title?.map((t) => t.plain_text).join("") || "Protocol";
  return { title, text: blocksToText(await children(auth, id, 0)) };
}

type SearchHit = { id: string; properties?: Page["properties"] };

/**
 * Where a user's run logs go: the page they gave Glovology whose title says "Run Logs" (the
 * template has one), else the first page they gave it.
 */
async function userLogParent(auth: { token: string }): Promise<string> {
  const search = (query: string) =>
    call<{ results: SearchHit[] }>(auth, "/search", {
      method: "POST",
      body: JSON.stringify({ query, filter: { property: "object", value: "page" }, page_size: 10 }),
    });
  const titled = (await search("Run Logs")).results.find((p) =>
    Object.values(p.properties ?? {}).some((prop) => prop.title?.some((t) => /run logs/i.test(t.plain_text))),
  );
  const any = titled ?? (await search("")).results[0];
  if (!any)
    throw new NotionUnavailable(
      "Give Glovology a Notion page for run logs: Connect Notion again and pick one.",
    );
  return any.id;
}

export async function writeRunLog(run: RunRecord, auth?: NotionAuth): Promise<{ url: string }> {
  const parent = auth ? await userLogParent(auth) : env.notion.logParentId;
  if (!parent) throw new NotionUnavailable("No Notion page is set for run logs.");
  const plan = runLogPlan(run);
  const page = await call<{ id: string; url: string }>(auth, "/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: { page_id: notionId(parent) ?? parent },
      properties: { title: { title: [{ type: "text", text: { content: runLogTitle(run) } }] } },
      children: plan.page,
    }),
  });
  const append = (blockId: string, blocks: NotionBlock[]) =>
    call(auth, `/blocks/${blockId}/children`, {
      method: "PATCH",
      body: JSON.stringify({ children: blocks }),
    });
  if (plan.moreRows.length > 0) {
    const top = await call<{ results: NotionBlock[] }>(auth, `/blocks/${page.id}/children?page_size=10`);
    const table = top.results.find((b) => b.type === "table");
    if (!table?.id) throw new NotionUnavailable("The run log table could not be found to add its rows.");
    for (const rows of plan.moreRows) await append(table.id, rows);
  }
  for (const blocks of plan.tail) await append(page.id, blocks);
  return { url: page.url };
}
