/**
 * v1.155.0（2026-12-01 開発部・スライド制作 便②の 5）Dropbox のスクショを AI が見て仕分け、お手本はお手本くんへ入れる
 *
 *   shots__look … チャットの Dropbox の道具（download_link）が出した 1 回きりの住所を受け、画像を読んで 実績／お手本／使わない に分ける。
 *                 画像は保管庫（BACKUP_BUCKET の shots/stage/）に置いて stage を返す。同じ Dropbox の場所は 2 回見ない（KV に結果を残す）
 *   shots__keep … stage の画像をお手本くんへ入れる（入れ物 swipe-files の shots/・置き場は未整理・状態は未活用）。同じ stage は 2 回入れない
 *   ・Dropbox の原本は動かさない・消さない。実績はここでは入れない（Dropbox の道具で実績の取り込み用のフォルダへ写し、マーケくんの取り込みに任せる）
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Env } from "./index.js";

const MODEL = "claude-haiku-4-5-20251001";
const SWIPE_OWNER = "VrMwzeSceqWeXVQOrm8kpu4uVR33";
const SEEN = "shots_seen:";
const KEPT = "shots_kept:";
const MAX_BYTES = 5 * 1024 * 1024; // Claude に渡せる画像の上限
export const KINDS = ["実績", "お手本", "使わない"] as const;
export type Look = { kind: (typeof KINDS)[number]; title: string; why: string; whose: "me" | "person" | null; names: boolean };

const ok = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v, null, 1) }] });
const sbHead = (env: Env) => ({ apikey: env.SUPABASE_SERVICE_ROLE_KEY, ...(/^eyJ/.test(String(env.SUPABASE_SERVICE_ROLE_KEY || "")) ? { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } : {}) });

/** Dropbox の 1 回きりの住所だけを受ける（よその住所を読みに行かない） */
export function okDropboxUrl(u: string): boolean {
  try { const x = new URL(u); return x.protocol === "https:" && /(^|\.)dl\.dropboxusercontent\.com$/.test(x.hostname); } catch { return false; }
}
async function sha(s: string | ArrayBuffer): Promise<string> {
  const b = typeof s === "string" ? new TextEncoder().encode(s) : new Uint8Array(s);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(x => x.toString(16).padStart(2, "0")).join("");
}
const extOf = (type: string, name: string) => (/png/.test(type) ? "png" : /jpe?g/.test(type) ? "jpg" : /webp/.test(type) ? "webp" : /gif/.test(type) ? "gif" : (name.match(/\.(png|jpe?g|webp|gif)$/i)?.[1] || "png").toLowerCase().replace("jpeg", "jpg"));
const typeOf = (ext: string) => (ext === "jpg" ? "image/jpeg" : `image/${ext}`);
function b64(buf: ArrayBuffer): string {
  const a = new Uint8Array(buf); let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
}

export const LOOK_PROMPT = `あなたはシアニン（Naoki・X 運用と言語化のコンサルタント・発信者）のスクショを仕分ける係です。1 枚を見て、次の 3 つのどれかに分けます。
- 実績：シアニン本人の成果（フォロワー数・インプレッション・note のスキや売上・申込や入金の通知・バズったポスト）、生徒やお客さんの成果報告・感想・お礼の DM やポスト。LP やスライドで「実績・お客さんの声」として使えるもの
- お手本：ほかの人の良いポスト・記事・図解・スライド・LP・広告・デザインなど、作るときに参考にしたいもの
- 使わない：作業中の画面・アプリの開発や設定・エラー・地図や予約などの私用・何か分からないもの・同じ画面の撮り直し
迷ったら「使わない」にします。数字や名前を作らず、写っているものだけで判断します。
JSON だけを返します（コードブロック不要）：
{"kind":"実績|お手本|使わない","title":"何のスクショか（30 字まで）","why":"そう分けた理由（40 字まで）","whose":"me|person|null（実績のときだけ。本人の成果は me、生徒やお客さんは person）","names":true か false（人の名前やアイコンが読める形で写っているか）}`;

export function parseLook(raw: string): Look {
  let d: any; try { d = JSON.parse(raw.replace(/```json|```/g, "").trim()); } catch { throw new Error(`AI の返事を読めません：${raw.slice(0, 120)}`); }
  const kind = (KINDS as readonly string[]).includes(d?.kind) ? d.kind : "使わない";
  return {
    kind, title: String(d?.title || "").slice(0, 30), why: String(d?.why || "").slice(0, 40),
    whose: kind === "実績" && (d?.whose === "me" || d?.whose === "person") ? d.whose : null, names: d?.names === true,
  };
}

async function lookOne(env: Env, it: { name: string; path: string; url: string }) {
  const seenKey = SEEN + (await sha(it.path.toLowerCase()));
  const prev = (await env.OAUTH_KV.get(seenKey, "json")) as (Look & { stage: string | null }) | null;
  if (prev) return { path: it.path, ...prev, cached: true };
  if (!okDropboxUrl(it.url)) return { path: it.path, error: "Dropbox の 1 回きりの住所（dl.dropboxusercontent.com）だけ受けます" };
  const r = await fetch(it.url);
  if (!r.ok) return { path: it.path, error: `Dropbox から読めません（${r.status}）。住所は 1 回きりなので取り直してください` };
  const buf = await r.arrayBuffer();
  const ext = extOf(r.headers.get("Content-Type") || "", it.name);
  if (!/^(png|jpg|webp|gif)$/.test(ext)) return { path: it.path, error: "画像ではありません" };
  const stage = (await sha(buf)).slice(0, 24);
  await env.BACKUP_BUCKET.put(`shots/stage/${stage}.${ext}`, buf, { httpMetadata: { contentType: typeOf(ext) }, customMetadata: { from: it.path.slice(0, 500) } });
  let look: Look;
  if (buf.byteLength > MAX_BYTES) look = { kind: "使わない", title: it.name.slice(0, 30), why: "大きすぎて AI が読めない（5MB 超）。手で見る", whose: null, names: false };
  else {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 300, system: LOOK_PROMPT, messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: typeOf(ext), data: b64(buf) } },
        { type: "text", text: `ファイル名：${it.name.slice(0, 120)}` },
      ] }] }),
    });
    if (!res.ok) return { path: it.path, stage: `${stage}.${ext}`, error: `AI が読めませんでした（${res.status}）` };
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    look = parseLook(data.content?.find(c => c.type === "text")?.text || "{}");
  }
  const v = { ...look, stage: `${stage}.${ext}` };
  await env.OAUTH_KV.put(seenKey, JSON.stringify(v));
  return { path: it.path, ...v };
}

async function keepOne(env: Env, a: { stage: string; title: string; why?: string; dropbox_path?: string }) {
  if (!/^[0-9a-f]{24}\.(png|jpg|webp|gif)$/.test(a.stage)) return { stage: a.stage, error: "stage の形が違います（shots__look の戻り値をそのまま渡す）" };
  const keptKey = KEPT + a.stage;
  const done = await env.OAUTH_KV.get(keptKey);
  if (done) return { stage: a.stage, swipe_id: done, already: true };
  const obj = await env.BACKUP_BUCKET.get(`shots/stage/${a.stage}`);
  if (!obj) return { stage: a.stage, error: "保管庫に画像がありません。shots__look からやり直してください" };
  const ext = a.stage.split(".")[1];
  const name = `shots/${crypto.randomUUID()}.${ext}`;
  const up = await fetch(`${env.SUPABASE_URL}/storage/v1/object/swipe-files/${name}`, { method: "POST", headers: { ...sbHead(env), "Content-Type": typeOf(ext), "x-upsert": "false" }, body: await obj.arrayBuffer() });
  if (!up.ok) return { stage: a.stage, error: `お手本くんの入れ物に上げられません（${up.status}）` };
  const shot = `${env.SUPABASE_URL}/storage/v1/object/public/swipe-files/${name}`;
  const row = {
    // file_url にも画像の住所を入れる（sw_swipes は source_url・body・file_url のどれかが必須。props.shot だけだと 400 で入らない）
    user_id: SWIPE_OWNER, source_url: null, file_url: shot, title: a.title.slice(0, 120) || "スクショ", title_auto: false, reason: (a.why || "").slice(0, 400),
    source_type: "その他", status: "未活用", visibility: "private", table_id: null, refs: [], labels: [], grade: 0,
    props: { shot, from: "dropbox", ...(a.dropbox_path ? { dropbox_path: a.dropbox_path.slice(0, 500) } : {}) },
  };
  const ins = await fetch(`${env.SUPABASE_URL}/rest/v1/sw_swipes`, { method: "POST", headers: { ...sbHead(env), "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(row) });
  if (!ins.ok) return { stage: a.stage, error: `お手本くんに書けません（${ins.status}）` };
  const id = String(((await ins.json()) as any[])[0]?.id || "");
  await env.OAUTH_KV.put(keptKey, id);
  return { stage: a.stage, swipe_id: id, shot };
}

export function registerShotTools(server: McpServer, env: Env): void {
  server.tool("shots__look",
    "Dropbox のスクショを AI が見て 実績／お手本／使わない に分ける（v1.155.0）。items に Dropbox の道具 download_link が返した 1 回きりの住所（url）と、その場所（path・path_display）と名前を最大 25 件。同じ場所は 2 回見ず、前の結果を返す（cached）。画像は保管庫に置き stage を返す（お手本くんへ入れるときに shots__keep へ渡す）。Dropbox の原本は動かさない。戻り値: { ok, items: [{ path, kind, title, why, whose, names, stage, cached? , error? }] }",
    { items: z.array(z.object({ name: z.string().max(300), path: z.string().min(1).max(1000), url: z.string().max(2000) })).min(1).max(25) },
    async (a) => {
      const out = [];
      for (const it of a.items) { try { out.push(await lookOne(env, it)); } catch (e) { out.push({ path: it.path, error: String((e as Error)?.message || e).slice(0, 200) }); } }
      return ok({ ok: true, items: out });
    });
  server.tool("shots__keep",
    "shots__look でお手本に分けたスクショを、お手本くんへ入れる（置き場は未整理・状態は未活用・持ち主だけ見える）。Naoki が試しの表で OK した分だけ渡す。同じ stage は 2 回入れない。戻り値: { ok, items: [{ stage, swipe_id, shot?, already?, error? }] }",
    { items: z.array(z.object({ stage: z.string().max(40), title: z.string().min(1).max(120), why: z.string().max(400).optional(), dropbox_path: z.string().max(1000).optional() })).min(1).max(25) },
    async (a) => {
      const out = [];
      for (const it of a.items) { try { out.push(await keepOne(env, it)); } catch (e) { out.push({ stage: it.stage, error: String((e as Error)?.message || e).slice(0, 200) }); } }
      return ok({ ok: true, items: out });
    });
}
