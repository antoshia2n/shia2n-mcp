/**
 * shia2n-mcp / src/tools-more.ts / 初版 v1.158.0（2026-12-03 開発部・統括の依頼 台帳 #191・Naoki「OK」11:11）
 *
 * 奥の口。Claude の入口（/mcp）で、毎日は使わない道具を一覧から外し、要るときだけ取りに行く形にする。
 * 新しいチャットは道具の一覧（説明と引数）をやりとりのたびに読み直すため、一覧が長いほど使える量が減る。
 *
 * - 道具は今までどおり全部 server に登録する。そのあと registerMoreTools が、道具の一覧（tools/list）の返事から、
 *   一覧に残す道具（more-core の FRONT_PREFIXES）以外を外す。道具の中身・名前は変えない。
 * - 一覧から外した道具も、名前で直接呼べば今までどおり動く（v1.158.1）。前の一覧を覚えたままのチャットや、
 *   道具の名前を書いた予約タスクを止めないため。v1.158.0 は SDK の disable を使い、直接呼ぶと「disabled」で断っていた。
 * - more__find：言葉・アプリ・名前で絞って、奥の道具の説明と引数を返す。
 * - more__call：奥の道具を名前と引数で呼ぶ。引数の確かめと実行は SDK の本物の処理（validateToolInput・executeToolHandler）を通す。
 * - GPT の入口（/content/mcp・/anken/mcp）には入れない（そもそも道具が少ない）。
 * - 必ず createMcpServer の最後に呼ぶ（後から登録した道具は一覧に残ってしまうため）。
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { normalizeObjectSchema } from "@modelcontextprotocol/sdk/server/zod-compat.js";
import { toJsonSchemaCompat } from "@modelcontextprotocol/sdk/server/zod-json-schema-compat.js";
import { z } from "zod";
import { asMcpTextResult } from "./app-client.js";
import { findTools, isFront, nearNames, type ToolInfo } from "./more-core.js";

type Registered = {
  description?: string;
  inputSchema?: unknown;
  enabled: boolean;
  handler: unknown;
};

function registry(server: McpServer): Record<string, Registered> {
  const r = (server as any)._registeredTools;
  if (!r || typeof r !== "object") throw new Error("more: SDK の道具の置き場（_registeredTools）が見つかりません。SDK の版を確かめてください。");
  return r;
}

function schemaOf(t: Registered): ToolInfo["schema"] {
  try {
    const obj = normalizeObjectSchema(t.inputSchema as any);
    return obj ? (toJsonSchemaCompat(obj as any, { strictUnions: true, pipeStrategy: "input" }) as any) : null;
  } catch {
    return null;
  }
}

/** 奥にある道具（一覧に出していないもの）の説明と引数 */
export function backTools(server: McpServer): ToolInfo[] {
  return Object.entries(registry(server))
    .filter(([name, t]) => t.enabled && !isFront(name))
    .map(([name, t]) => ({ name, description: t.description ?? "", schema: schemaOf(t) }));
}

export function registerMoreTools(server: McpServer): { front: number; back: number } {
  const reg = registry(server);

  server.tool(
    "more__find",
    "一覧に出ていない shia2n-mcp の道具（案件くん anken・スライド slides・売上 sales_manager・思考整理くん mindmap・スキル skills・レシピ recipes・会員 members・ゲート gate・X攻略くん xbunseki・note攻略くん notekoryaku・録画 zoom_archive・マーケくん b など）を探す。何も渡さないとアプリの並び。app（アプリの名前）か query（言葉・空白で区切ると全部を含むもの）で絞ると当たった道具だけ返し、3 本以下なら説明の全文と引数の形も返す。name に道具の名前を渡すとその 1 本の説明と引数の形。呼ぶときは more__call。",
    {
      query: z.string().max(200).optional().describe("言葉（例「スライド 画像」「売上 未入金」）"),
      app: z.string().max(40).optional().describe("アプリの名前（道具の名前の __ より前。例 anken・slides）"),
      name: z.string().max(80).optional().describe("道具の名前そのもの（例 recipes__get）"),
      limit: z.number().int().min(1).max(20).optional().describe("返す本数の上限（既定 10）"),
    },
    async (args) => asMcpTextResult(findTools(backTools(server), args))
  );

  server.tool(
    "more__call",
    "一覧に出ていない shia2n-mcp の道具を 1 つ呼ぶ。指示・スキル・予約タスクに書かれた道具（例 recipes__get・zoom_archive__search・anken__search・slides__start）が一覧に無いときは、ここに名前をそのまま渡す。tool に道具の名前、arguments に引数。引数の形が分からなければ先に more__find（name に道具の名前）。戻り値はその道具の返事そのまま。",
    {
      tool: z.string().regex(/^[A-Za-z0-9_]{2,80}$/).describe("道具の名前（例 recipes__get）"),
      arguments: z.record(z.string(), z.unknown()).optional().describe("その道具の引数。省略時は空"),
    },
    async ({ tool, arguments: args }, extra) => {
      const t = registry(server)[tool];
      if (!t || tool.startsWith("more__")) {
        return asMcpTextResult({ ok: false, message: `${tool} という道具はありません。`, 近い道具: nearNames(backTools(server), tool) });
      }
      const s = server as any;
      let parsed: unknown;
      try {
        parsed = await s.validateToolInput(t, args ?? {}, tool);
      } catch (e) {
        return asMcpTextResult({ ok: false, message: e instanceof Error ? e.message : String(e), 次に: `more__find に name: "${tool}" を渡すと引数の形が見える。` });
      }
      return s.executeToolHandler(t, parsed, extra);
    }
  );

  // 道具の一覧の返事から奥の道具を外す（SDK が作った返事をそのまま使い、並びと形は変えない）
  const handlers: Map<string, (req: unknown, extra: unknown) => Promise<any>> | undefined = (server.server as any)._requestHandlers;
  const list = handlers?.get("tools/list");
  if (!handlers || !list) throw new Error("more: SDK の道具の一覧の口（tools/list）が見つかりません。SDK の版を確かめてください。");
  handlers.set("tools/list", async (req, extra) => {
    const r = await list(req, extra);
    return { ...r, tools: (r?.tools ?? []).filter((t: { name: string }) => isFront(t.name)) };
  });

  const names = Object.entries(reg).filter(([, t]) => t.enabled).map(([n]) => n);
  const front = names.filter(isFront).length;
  return { front, back: names.length - front };
}
