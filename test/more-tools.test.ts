// v1.158.0：奥の口を本物の McpServer とクライアントでつないで試す。走らせ方：esbuild で束ねてから node --test
import test from "node:test";
import assert from "node:assert/strict";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import { registerMoreTools } from "../src/tools-more.js";

async function setup() {
  const server = new McpServer({ name: "t", version: "0" });
  server.tool("ai_log__add", "毎日使う", { title: z.string() }, async ({ title }) => ({ content: [{ type: "text" as const, text: `log:${title}` }] }));
  server.tool("anken__search", "案件を探す。", { q: z.string().min(1), n: z.number().int().optional() }, async ({ q, n }) => ({ content: [{ type: "text" as const, text: `hit:${q}:${n ?? "-"}` }] }));
  (server as any).registerTool("slides__put_image", { description: "画像を書き戻す。", inputSchema: { no: z.number().int().min(1) } }, async ({ no }: { no: number }) => ({ content: [{ type: "text" as const, text: `img:${no}` }] }));
  const counts = registerMoreTools(server);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "c", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, counts };
}
const text = (r: any) => r.content[0].text as string;

test("一覧には毎日使う道具と奥の口だけが出る", async () => {
  const { client, counts } = await setup();
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["ai_log__add", "more__call", "more__find"]);
  assert.deepEqual(counts, { front: 3, back: 2 });
});

test("more__call は奥の道具を本物の引数の確かめを通して呼ぶ", async () => {
  const { client } = await setup();
  assert.equal(text(await client.callTool({ name: "more__call", arguments: { tool: "anken__search", arguments: { q: "LP", n: 2 } } })), "hit:LP:2");
  assert.equal(text(await client.callTool({ name: "more__call", arguments: { tool: "slides__put_image", arguments: { no: 3 } } })), "img:3");
  const bad = JSON.parse(text(await client.callTool({ name: "more__call", arguments: { tool: "anken__search", arguments: { q: "" } } })));
  assert.equal(bad.ok, false);
  assert.match(bad.message, /anken__search/);
  const none = JSON.parse(text(await client.callTool({ name: "more__call", arguments: { tool: "anken__serch" } })));
  assert.equal(none.ok, false);
  assert.equal(none.近い道具[0], "anken__search");
});

test("一覧から外した道具も、名前で直接呼べば今までどおり動く（前の一覧を覚えたチャット・予約タスクのため）", async () => {
  const { client } = await setup();
  assert.equal(text(await client.callTool({ name: "anken__search", arguments: { q: "LP" } })), "hit:LP:-");
  assert.equal(text(await client.callTool({ name: "slides__put_image", arguments: { no: 1 } })), "img:1");
});

test("more__find は奥の道具だけを探し、少なければ引数の形も返す", async () => {
  const { client } = await setup();
  const r = JSON.parse(text(await client.callTool({ name: "more__find", arguments: { query: "案件" } })));
  assert.equal(r.count, 1);
  assert.equal(r.items[0].name, "anken__search");
  assert.deepEqual(r.items[0].引数の形.required, ["q"]);
  const apps = JSON.parse(text(await client.callTool({ name: "more__find", arguments: {} })));
  assert.deepEqual(apps.アプリ.map((x: any) => x.app).sort(), ["anken", "slides"]);
});
