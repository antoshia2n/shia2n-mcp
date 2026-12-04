/**
 * shia2n-mcp / src/voice-core.ts / 初版 v1.160.0（2026-12-04 開発部・統括の依頼「声を作る道具」台帳 #211・作る前の 1 枚に Naoki「OK」11:38・届く道 11:42）
 *
 * 声を作る道具（voice__speak）の計算だけ。Google にも R2 にも触らない（試験で回せるようにするため）。
 * - wavInfo：WAV（LINEAR16）の頭を読み、長さ（秒）を出す
 * - 声の住所 https://voice.shia2n.jp/v/<id>/<exp>/<sig>.wav：1 時間で切れる。sig は MCP_SERVER_SECRET の HMAC
 *   （作業場の出口に足した宛先は voice.shia2n.jp だけ。この住所では声のほかは何も返さない）
 */

export const VOICE_HOST = "voice.shia2n.jp";
export const VOICE_PATH = "/v/";
export const VOICE_PREFIX = "voice/"; // R2（BACKUP_BUCKET）の中の置き場
export const VOICE_TTL_SEC = 3600; // 住所の期限
export const VOICE_KEEP_MS = 24 * 3600 * 1000; // R2 に残す長さ（これより古い声は次に作るときに消す）
export const TEXT_MAX = 300; // 1 回に渡すのは 1 文

export type WavInfo = { sampleRate: number; channels: number; bits: number; dataBytes: number; seconds: number };

/** WAV の頭を読む。fmt と data の塊を探し、data の長さから秒を出す（data の長さが壊れていれば残りのバイト数で数える） */
export function wavInfo(bytes: Uint8Array): WavInfo {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (bytes.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("WAV ではありません");
  let o = 12, sampleRate = 0, channels = 0, bits = 0;
  while (o + 8 <= bytes.length) {
    const id = tag(o), size = dv.getUint32(o + 4, true), body = o + 8;
    if (id === "fmt ") {
      channels = dv.getUint16(body + 2, true);
      sampleRate = dv.getUint32(body + 4, true);
      bits = dv.getUint16(body + 14, true);
    } else if (id === "data") {
      if (!sampleRate || !channels || !bits) throw new Error("WAV の fmt が data より前にありません");
      const rest = bytes.length - body;
      const dataBytes = size > rest || size === 0 ? rest : size;
      const seconds = dataBytes / (sampleRate * channels * (bits / 8));
      return { sampleRate, channels, bits, dataBytes, seconds: Math.round(seconds * 1000) / 1000 };
    }
    o = body + size + (size % 2);
  }
  throw new Error("WAV に data がありません");
}

/** 頭の無い音（16bit・1ch の PCM）に WAV の頭を付ける。頭が既にあればそのまま返す */
export function ensureWav(bytes: Uint8Array, sampleRate = 24000): Uint8Array {
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF") return bytes;
  const out = new Uint8Array(44 + bytes.length), dv = new DataView(out.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  w(0, "RIFF"); dv.setUint32(4, 36 + bytes.length, true); w(8, "WAVE");
  w(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sampleRate, true); dv.setUint32(28, sampleRate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, "data"); dv.setUint32(40, bytes.length, true);
  out.set(bytes, 44);
  return out;
}

/** 話し方の指示。gemini のときだけ使う。空は無し、長すぎは止める */
export const STYLE_MAX = 400;
export function checkStyle(style: unknown): string | undefined {
  const s = String(style ?? "").replace(/\s+/g, " ").trim();
  if (!s) return undefined;
  if ([...s].length > STYLE_MAX) throw new Error(`話し方の指示は ${STYLE_MAX} 字までです`);
  return s;
}

/** 渡された文を確かめる。空・長すぎは止める */
export function checkText(text: unknown): string {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!t) throw new Error("文が空です");
  if ([...t].length > TEXT_MAX) throw new Error(`1 回に渡せるのは ${TEXT_MAX} 字までです（1 文ずつ渡してください）`);
  return t;
}

/** 話す速さ。0.5〜2.0、省略は 1.0 */
export function clampSpeed(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(2, Math.max(0.5, Math.round(n * 100) / 100));
}

/** .srt の時刻の形（00:00:01,234） */
export function srtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}

async function hmac(secret: string, msg: string): Promise<string> {
  if (!secret) throw new Error("MCP_SERVER_SECRET が無い");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`voice:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "").slice(0, 32);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function voiceUrl(secret: string, id: string, now = Date.now()): Promise<{ url: string; exp: number }> {
  const exp = Math.floor(now / 1000) + VOICE_TTL_SEC;
  return { url: `https://${VOICE_HOST}${VOICE_PATH}${id}/${exp}/${await hmac(secret, `${id}|${exp}`)}.wav`, exp };
}

export type VoicePath = { id: string; exp: number; sig: string };

export function parseVoicePath(pathname: string): VoicePath | null {
  const m = pathname.match(/^\/v\/([0-9a-f-]{36})\/(\d{10})\/([A-Za-z0-9_-]{32})\.wav$/);
  if (!m || !UUID.test(m[1])) return null;
  return { id: m[1], exp: +m[2], sig: m[3] };
}

function eq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** 期限の内側で、署名が合うときだけ通す（期限を先へ書き換えた住所も通さない） */
export async function checkVoicePath(secret: string, p: VoicePath, now = Date.now()): Promise<boolean> {
  if (p.exp * 1000 < now || p.exp * 1000 > now + (VOICE_TTL_SEC + 60) * 1000) return false;
  return eq(p.sig, await hmac(secret, `${p.id}|${p.exp}`));
}
