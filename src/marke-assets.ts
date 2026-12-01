/**
 * v1.155.0（2026-12-01 開発部・スライド制作 便②）マーケくんの実績・メディアの画像を返す窓口（読むだけ）
 *
 *   ・実績の正本はマーケくん。ここは同じ Supabase の表（b_results・b_media）を読み、画像はマーケくんの R2（結び MARKE_BUCKET）から読むだけ。書かない
 *   ・素材の住所  /slides/marke/<r|m>/<id>/<sig>          … スライドの素材に入れる住所。期限なし。開くたびに表を見て、
 *                                                          実績は載せてよい範囲が name か anon の行だけ返す（あとで no にすれば止まる）
 *   ・見るだけの住所 /slides/marke/v/<r|m>/<id>/<exp>/<sig> … お手本くんの「実績」で Naoki が見る用。1 時間で切れる。範囲を問わない
 *   ・sig は MCP_SERVER_SECRET の HMAC（推測できない）。anon の行は、誰の実績か（who_name）を外へ出さない
 */
import type { Env } from "./index.js";
export const MARKE_ASSET_PATH = "/slides/marke/";
export const MARKE_SITE = "https://lab.shia2n.jp/";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIEW_SEC = 3600;

export type MarkeResult = {
  id: string; whose: string | null; folder: string | null; title: string | null; who_name: string | null; achieved_on: string | null;
  publish: string | null; r2_key: string | null; content_type: string | null; link_url: string | null; checked: boolean | null; labels: string[] | null;
};
export type MarkeMedia = { id: string; kind: string; name: string | null; folder: string | null; r2_key: string | null; content_type: string | null };

const sbHead = (env: Env) => ({ apikey: env.SUPABASE_SERVICE_ROLE_KEY, ...(/^eyJ/.test(String(env.SUPABASE_SERVICE_ROLE_KEY || "")) ? { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } : {}) });
const R_COLS = "id,whose,folder,title,who_name,achieved_on,publish,r2_key,content_type,link_url,checked,labels";
const M_COLS = "id,kind,name,folder,r2_key,content_type";
const clean = (v: string) => v.replace(/[,()*%\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

async function rest<T>(env: Env, table: string, qs: string): Promise<T[]> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${qs}`, { headers: sbHead(env) });
  if (!r.ok) throw new Error(`マーケくんの表を読めません（${table}・${r.status}）。マーケくん側で表の形が変わった可能性があります`);
  return (await r.json()) as T[];
}
export const canPublish = (r: Pick<MarkeResult, "publish">) => r.publish === "name" || r.publish === "anon";

export async function findResults(env: Env, o: { q?: string; folder?: string; publish?: string; whose?: string; publishable?: boolean; limit?: number }): Promise<MarkeResult[]> {
  const w = clean(o.q || "");
  const p = [`select=${R_COLS}`, "archived=not.is.true", "order=created_at.desc", `limit=${Math.min(Math.max(o.limit || 60, 1), 200)}`];
  if (w) p.push(`or=(title.ilike.${encodeURIComponent(`*${w}*`)},who_name.ilike.${encodeURIComponent(`*${w}*`)},quote.ilike.${encodeURIComponent(`*${w}*`)},ai_text.ilike.${encodeURIComponent(`*${w}*`)})`);
  if (o.folder) p.push(`folder=eq.${encodeURIComponent(o.folder.slice(0, 80))}`);
  if (o.whose === "me" || o.whose === "person") p.push(`whose=eq.${o.whose}`);
  if (o.publishable) p.push("publish=in.(name,anon)");
  else if (o.publish && ["unknown", "name", "anon", "no"].includes(o.publish)) p.push(`publish=eq.${o.publish}`);
  return rest<MarkeResult>(env, "b_results", p.join("&"));
}
export async function findMediaImages(env: Env, q = "", limit = 30): Promise<MarkeMedia[]> {
  const w = clean(q);
  const p = [`select=${M_COLS}`, "kind=eq.image", "r2_key=not.is.null", "order=created_at.desc", `limit=${Math.min(Math.max(limit, 1), 60)}`];
  if (w) p.push(`or=(name.ilike.${encodeURIComponent(`*${w}*`)},folder.ilike.${encodeURIComponent(`*${w}*`)})`);
  return rest<MarkeMedia>(env, "b_media", p.join("&"));
}

async function hmac(env: Env, msg: string): Promise<string> {
  const secret = String(env.MCP_SERVER_SECRET || "");
  if (!secret) throw new Error("MCP_SERVER_SECRET が無い");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`marke-asset:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "").slice(0, 32);
}
const eq = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

/** 素材に入れる住所（期限なし・開くたびに載せてよいかを見る） */
export async function materialUrl(env: Env, origin: string, k: "r" | "m", id: string): Promise<string> {
  return `${origin}${MARKE_ASSET_PATH}${k}/${id}/${await hmac(env, `${k}|${id}`)}`;
}
/** お手本くんで見るだけの住所（1 時間） */
export async function viewUrl(env: Env, origin: string, k: "r" | "m", id: string, now = Date.now()): Promise<string> {
  const exp = Math.floor(now / 1000) + VIEW_SEC;
  return `${origin}${MARKE_ASSET_PATH}v/${k}/${id}/${exp}/${await hmac(env, `v|${k}|${id}|${exp}`)}`;
}

export type AssetPath = { view: boolean; k: "r" | "m"; id: string; exp?: number; sig: string };
export function parseAssetPath(pathname: string): AssetPath | null {
  const rest = pathname.startsWith(MARKE_ASSET_PATH) ? pathname.slice(MARKE_ASSET_PATH.length) : "";
  let m = rest.match(/^v\/(r|m)\/([0-9a-f-]{36})\/(\d{10})\/([A-Za-z0-9_-]{32})$/);
  if (m && UUID.test(m[2])) return { view: true, k: m[1] as "r" | "m", id: m[2].toLowerCase(), exp: +m[3], sig: m[4] };
  m = rest.match(/^(r|m)\/([0-9a-f-]{36})\/([A-Za-z0-9_-]{32})$/);
  if (m && UUID.test(m[2])) return { view: false, k: m[1] as "r" | "m", id: m[2].toLowerCase(), sig: m[3] };
  return null;
}
export async function checkSig(env: Env, a: AssetPath, now = Date.now()): Promise<boolean> {
  if (a.view) { if (!a.exp || a.exp * 1000 < now || a.exp * 1000 > now + (VIEW_SEC + 60) * 1000) return false; return eq(a.sig, await hmac(env, `v|${a.k}|${a.id}|${a.exp}`)); }
  return eq(a.sig, await hmac(env, `${a.k}|${a.id}`));
}

/** /slides/marke/… を返す */
export async function handleMarkeAsset(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method Not Allowed", { status: 405 });
  const a = parseAssetPath(new URL(request.url).pathname);
  if (!a || !(await checkSig(env, a))) return new Response("Not Found", { status: 404 });
  const bucket = env.MARKE_BUCKET;
  if (!bucket) return new Response("マーケくんの置き場にまだつないでいません", { status: 503 });
  let key: string | null = null, type: string | null = null;
  try {
    if (a.k === "r") {
      const row = (await rest<MarkeResult>(env, "b_results", `select=${R_COLS}&archived=not.is.true&id=eq.${a.id}`))[0];
      if (!row || (!a.view && !canPublish(row))) return new Response("Not Found", { status: 404 });
      key = row.r2_key; type = row.content_type;
    } else {
      const row = (await rest<MarkeMedia>(env, "b_media", `select=${M_COLS}&kind=eq.image&id=eq.${a.id}`))[0];
      if (!row) return new Response("Not Found", { status: 404 });
      key = row.r2_key; type = row.content_type;
    }
  } catch { return new Response("マーケくんの表を読めません", { status: 503 }); }
  if (!key) return new Response("Not Found", { status: 404 });
  const obj = await bucket.get(key);
  if (!obj) return new Response("Not Found", { status: 404 });
  const ct = obj.httpMetadata?.contentType || type || "image/png";
  if (!/^image\//.test(ct)) return new Response("Not Found", { status: 404 });
  return new Response(request.method === "HEAD" ? null : obj.body, { headers: {
    "Content-Type": ct, "X-Content-Type-Options": "nosniff",
    // 素材の住所は、載せてよい範囲を変えたら止まるように短く持たせる
    "Cache-Control": a.view ? "private, max-age=3000" : "public, max-age=300",
  } });
}
