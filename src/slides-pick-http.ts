/**
 * shia2n-mcp / src/slides-pick-http.ts / 新設（2026-12-01 開発部・スライド制作の便① v1.154.0）
 *
 * 思考整理くんの画面（右の「スライド」の欄）から呼ぶ受け口。依頼書：統括 2026-12-01 12:19／作る前の 1 枚とデモ5に Naoki OK（13:30）
 *   GET  /slides/pick?op=shelves            … トーンの棚と構図の棚（名前・見本の画像 1 枚・決まりがまだか）
 *   GET  /slides/pick?op=find&from=…&q=…    … 素材の候補。from＝swipe（お手本くん）・map（思考整理くんの枝の画像）・slide（過去のスライドの描いた枚）・
 *                                             post（コンテンツくんのポスト）・result（マーケくんの実績。載せてよい name／anon の行だけ）・media（マーケくんのメディアの画像）
 *   POST /slides/pick { op:"add_layout", name, group, image_url? | swipe_id? } … 構図の棚に足す（決まりは AI が見本から書く）
 *   POST /slides/pick { op:"add_tone",   name, image_url? | swipe_id? }        … トーンの棚に見本だけで足す（決まりは AI が見本から書く）
 *
 * 守り方は haaku-task-link-http.ts と同じ
 *   ・呼べるのは思考整理くんの住所（https://mindmap.shia2n.jp）から開いた画面だけ
 *   ・Firebase のログインの札を確かめ、Naoki 本人（NAOKI_UID）のときだけ
 *   ・受ける画像の住所は仕組みの置き場だけ（okMaterialUrl）。よそのサイトの画像は棚に入れない
 */
import type { Env } from "./index.js";
import { verifyIdToken } from "./gate.js";
import { callB } from "./tools-b.js";
import { imgUrlOf, type MNodes } from "./mindmap-core.js";
import {
  INDEX_KEY, DECK_PREFIX, parseDeck, searchSlides, swipeRows, swipeImageOf, swipesByIds, okMaterialUrl, newId, nowIso,
  loadTones, saveTones, loadLayouts, saveLayouts, LAYOUT_GROUPS, type Deck,
} from "./slides.js";

export const MINDMAP_ORIGIN = "https://mindmap.shia2n.jp";
export const SLIDES_PICK_PATH = "/slides/pick";
const headers = { "Access-Control-Allow-Origin": MINDMAP_ORIGIN, "Vary": "Origin", "Cache-Control": "no-store" };
const res = (body: unknown, status = 200) => Response.json(body, { status, headers });

export type PickItem = { id: string; title: string; meta: string; img?: string; url?: string; publish?: "name" | "anon" };
export const FROMS = ["swipe", "map", "slide", "post", "result", "media"] as const;
const clean = (v: string) => v.replace(/[,()*%\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
const sbHead = (env: Env) => ({ apikey: env.SUPABASE_SERVICE_ROLE_KEY, ...(/^eyJ/.test(String(env.SUPABASE_SERVICE_ROLE_KEY || "")) ? { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } : {}) });

/** マーケくんの道具の返事（content[0].text の JSON）を取り出す */
function bJson(r: unknown): any {
  const t = r && typeof r === "object" && Array.isArray((r as any).content) ? (r as any).content[0]?.text : null;
  if (typeof t !== "string") return r;
  try { return JSON.parse(t); } catch { return null; }
}
/** マーケくんの実績から、載せてよい（name／anon）行だけを候補にする。数字を人が確かめていない行は meta に書く */
export function resultItems(rows: any[]): PickItem[] {
  return (Array.isArray(rows) ? rows : []).filter(r => r && (r.publish === "name" || r.publish === "anon")).map(r => ({
    id: String(r.id), title: String(r.title || "（成果なし）").slice(0, 120),
    meta: [r.whose === "me" ? "自分の実績" : "生徒・お客さんの実績", r.checked ? "" : "数字はまだ確かめていない"].filter(Boolean).join("・"),
    publish: r.publish, ...(r.link_url ? { url: String(r.link_url) } : {}),
  }));
}
/** マップの枝に貼った画像（名前の一致したマップから・30 件まで） */
export function mapImageItems(rows: { id: string; title?: string; root: string; nodes: MNodes }[], supabaseUrl: string | undefined): PickItem[] {
  const out: PickItem[] = [];
  for (const r of rows) for (const n of Object.values(r.nodes || {})) {
    const img = imgUrlOf(n, supabaseUrl); if (!img) continue;
    out.push({ id: `${r.id}:${n.id}`, title: `${(r.title || "無題").slice(0, 40)} › ${(n.text || "（名前なし）").trim().slice(0, 40)}`, meta: "思考整理くん", img });
    if (out.length >= 30) return out;
  }
  return out;
}

async function find(env: Env, from: string, q: string): Promise<PickItem[]> {
  const w = clean(q);
  if (from === "swipe") {
    const parts = [...(w ? [`or=(title.ilike.${encodeURIComponent(`*${w}*`)},excerpt.ilike.${encodeURIComponent(`*${w}*`)})`] : []), "order=created_at.desc", "limit=40"];
    return (await swipeRows(env, parts.join("&"))).map(r => ({ r, img: swipeImageOf(r) })).filter(x => x.img).slice(0, 20)
      .map(({ r, img }) => ({ id: r.id, title: r.title || "（題なし）", meta: (r.labels || []).slice(0, 3).join("・") || "お手本くん", img: img! }));
  }
  if (from === "map") {
    const qs = `select=id,title,root,nodes&user_id=eq.${encodeURIComponent(env.NAOKI_UID)}&is_template=is.false${w ? `&title=ilike.${encodeURIComponent(`*${w}*`)}` : ""}&order=updated_at.desc&limit=8`;
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/mm_maps?${qs}`, { headers: sbHead(env) });
    if (!r.ok) throw new Error(`思考整理くんを読めません（${r.status}）`);
    return mapImageItems(await r.json(), env.SUPABASE_URL);
  }
  if (from === "slide") {
    const idx = (((await env.OAUTH_KV.get(INDEX_KEY, "json")) as { id: string }[]) || []).slice(0, 30);
    const decks = (await Promise.all(idx.map(x => env.OAUTH_KV.get(DECK_PREFIX + x.id, "json").then(v => parseDeck(v)).catch(() => null)))).filter((x): x is Deck => !!x);
    return searchSlides(decks, w, 20).map(x => ({ id: `${x.deck_id}:${x.no}`, title: x.title, meta: `${x.deck.slice(0, 30)} ${x.no}枚目`, img: x.image }));
  }
  if (from === "post") {
    const qs = `select=id,title,post_type,platform,datetime&user_id=eq.${encodeURIComponent(env.NAOKI_UID)}${w ? `&title=ilike.${encodeURIComponent(`*${w}*`)}` : ""}&order=id.desc&limit=20`;
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/posts?${qs}`, { headers: sbHead(env) });
    if (!r.ok) throw new Error(`コンテンツくんを読めません（${r.status}）`);
    return ((await r.json()) as any[]).map(p => ({ id: String(p.id), title: p.title || "（題なし）", meta: [p.post_type, p.platform, (p.datetime || "").slice(0, 10)].filter(Boolean).join("・") || "コンテンツくん" }));
  }
  if (from === "result") {
    const r = bJson(await callB(env, "tools/call", { name: "find_results", arguments: { ...(w ? { q: w } : {}), limit: 100 } }));
    if (!r || r.ok === false) throw new Error(`マーケくんの実績を読めません${r?.message ? `（${r.message}）` : ""}`);
    return resultItems(r.items).slice(0, 30);
  }
  if (from === "media") {
    const r = bJson(await callB(env, "tools/call", { name: "list_media", arguments: { kind: "image", ...(w ? { q: w } : {}), limit: 30 } }));
    if (!r || r.ok === false) throw new Error(`マーケくんのメディアを読めません${r?.message ? `（${r.message}）` : ""}`);
    return (Array.isArray(r.items) ? r.items : []).map((m: any) => ({ id: String(m.id), title: String(m.name || "（名前なし）"), meta: `マーケくん・${m.folder || "メディア"}` }));
  }
  throw new Error("from が違います");
}

/** POST の中身を確かめる（決まった欄だけ） */
export function parseAddBody(raw: string): { op: "add_layout" | "add_tone"; name: string; group?: string; image_url?: string; swipe_id?: string } {
  if (raw.length > 4096) throw new Error("body_too_large");
  let d: any; try { d = JSON.parse(raw); } catch { throw new Error("invalid_json"); }
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new Error("invalid_body");
  const allowed = new Set(["op", "name", "group", "image_url", "swipe_id"]);
  if (Object.keys(d).some(k => !allowed.has(k))) throw new Error("invalid_body");
  if (d.op !== "add_layout" && d.op !== "add_tone") throw new Error("invalid_op");
  const name = typeof d.name === "string" ? d.name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  if (!name) throw new Error("名前を書いてください");
  if (d.op === "add_layout" && !LAYOUT_GROUPS.includes(d.group)) throw new Error("何を見せる型かを選んでください");
  const image_url = typeof d.image_url === "string" ? d.image_url : undefined;
  const swipe_id = typeof d.swipe_id === "string" && /^[0-9a-f-]{36}$/i.test(d.swipe_id) ? d.swipe_id.toLowerCase() : undefined;
  if (!image_url && !swipe_id) throw new Error("見本の画像を選んでください");
  return { op: d.op, name, ...(d.op === "add_layout" ? { group: d.group } : {}), ...(image_url ? { image_url } : {}), ...(swipe_id ? { swipe_id } : {}) };
}

export async function handleSlidesPick(request: Request, env: Env): Promise<Response> {
  if (request.headers.get("Origin") !== MINDMAP_ORIGIN) return Response.json({ error: "origin_not_allowed" }, { status: 403 });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...headers, "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Authorization,Content-Type", "Access-Control-Max-Age": "300" } });
  if (!["GET", "POST"].includes(request.method)) return res({ error: "method_not_allowed" }, 405);
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return res({ error: "missing_firebase_token", message: "ログインの札がありません。開き直してください" }, 401);
  let who; try { who = await verifyIdToken(auth.slice(7)); } catch { return res({ error: "firebase_auth_failed", message: "ログインを確かめられませんでした。少しおいてもう一度" }, 503); }
  if (!who || !env.NAOKI_UID || who.uid !== env.NAOKI_UID) return res({ error: "not_authorized_owner", message: "Naoki 本人のログインではありません" }, 403);

  try {
    if (request.method === "GET") {
      const u = new URL(request.url); const op = u.searchParams.get("op");
      if (op === "shelves") {
        const [tones, layouts] = await Promise.all([loadTones(env), loadLayouts(env)]);
        return res({ ok: true,
          tones: tones.map(t => ({ id: t.id, name: t.name, image: t.images[0]?.url || null, rules_empty: !t.rules.trim() })),
          layouts: layouts.map(l => ({ id: l.id, name: l.name, group: l.group, image: l.images[0]?.url || null, rules_empty: !l.rules.trim() })) });
      }
      if (op === "find") {
        const from = u.searchParams.get("from") || "";
        if (!(FROMS as readonly string[]).includes(from)) return res({ error: "invalid_from" }, 400);
        return res({ ok: true, from, items: await find(env, from, u.searchParams.get("q") || "") });
      }
      return res({ error: "invalid_op" }, 400);
    }
    const body = parseAddBody(await request.text());
    let url = body.image_url, note: string | undefined;
    if (body.swipe_id) { const sw = (await swipesByIds(env, [body.swipe_id])).get(body.swipe_id); if (!sw) return res({ ok: false, message: "そのお手本くんは見つからないか、画像がありません" }, 400); url = sw.image; note = `お手本くん「${sw.title.slice(0, 60)}」`; }
    else if (!url || !okMaterialUrl(url, env.SUPABASE_URL)) return res({ ok: false, message: "見本の画像は、思考整理くんに上げた画像かお手本くんから選んでください" }, 400);
    const img = { url: url!, ...(note ? { note } : {}) };
    if (body.op === "add_layout") {
      const list = await loadLayouts(env);
      if (list.some(l => l.name === body.name)) return res({ ok: false, message: `「${body.name}」はもう構図の棚にあります。別の名前にしてください` }, 409);
      const item = { id: newId().slice(0, 8), name: body.name, group: body.group!, images: [img], rules: "", at: nowIso() };
      await saveLayouts(env, [item, ...list]);
      return res({ ok: true, layout: { id: item.id, name: item.name, group: item.group, image: url, rules_empty: true } });
    }
    const tones = await loadTones(env);
    if (tones.some(t => t.name === body.name)) return res({ ok: false, message: `「${body.name}」はもうトーンの棚にあります。別の名前にしてください` }, 409);
    const t = { id: newId().slice(0, 8), name: body.name, rules: "", images: [img], at: nowIso() };
    await saveTones(env, [t, ...tones]);
    return res({ ok: true, tone: { id: t.id, name: t.name, image: url, rules_empty: true } });
  } catch (e) {
    const m = String((e as Error)?.message || e);
    return res({ ok: false, message: m }, /^(invalid_|body_too|名前|何を|見本)/.test(m) ? 400 : 502);
  }
}
