/**
 * shia2n-mcp / src/voice.ts / 初版 v1.160.0（2026-12-04 開発部・統括の依頼「声を作る道具」台帳 #211）
 *
 * voice__speak：台本の 1 文を受け取り、声（WAV）を作って R2 に置き、1 時間で切れる住所と長さ（秒）を返す。
 * - 声を作る中身（engine）は ENGINES の 1 か所。最初は Google の Chirp 3 HD。Gemini TTS・ElevenLabs はここに 1 つ足して
 *   VOICE_ENGINE（wrangler の vars）を替えれば移れる。道具の名前・返す形は変えない
 * - 鍵は shia2n-mcp の側だけ（Google は既存の FIREBASE_SA_EMAIL / FIREBASE_SA_PRIVATE_KEY・住所の署名は MCP_SERVER_SECRET）。
 *   作業場（claude.ai）に置く鍵は無い
 * - 音声そのものはチャットへ流さない（1 分で約 30 万字になる見込みのため）。返すのは住所・秒・文字数だけ
 * - 置き場は BACKUP_BUCKET の voice/。24 時間より古い声は、次に作るときに消す
 * - 一覧には出さない（奥の口 more__find・more__call から呼ぶ。頭の voice は more-core の FRONT_PREFIXES に無い）
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Env } from "./index.js";
import { asMcpTextResult } from "./app-client.js";
import { getGoogleTokenForScope } from "./google-token.js";
import {
  VOICE_HOST, VOICE_PREFIX, VOICE_KEEP_MS, TEXT_MAX,
  wavInfo, checkText, clampSpeed, srtTime, voiceUrl, parseVoicePath, checkVoicePath,
} from "./voice-core.js";

export type SynthOpts = { voice?: string; speed: number };
export type Engine = { id: string; label: string; defaultVoice: string; synth(env: Env, text: string, o: SynthOpts): Promise<Uint8Array> };

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Google Cloud Text-to-Speech（Chirp 3 HD・日本語）。LINEAR16 を頼むと WAV の頭つきで返る */
const google: Engine = {
  id: "google",
  label: "Google Chirp 3 HD",
  defaultVoice: "ja-JP-Chirp3-HD-Kore",
  async synth(env, text, o) {
    const token = await getGoogleTokenForScope(env, "https://www.googleapis.com/auth/cloud-platform");
    const name = o.voice || this.defaultVoice;
    const r = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: name.slice(0, 5), name },
        audioConfig: { audioEncoding: "LINEAR16", speakingRate: o.speed },
      }),
    });
    const body = await r.text();
    if (!r.ok) {
      const msg = (() => { try { return JSON.parse(body)?.error?.message || body; } catch { return body; } })();
      const hint = /SERVICE_DISABLED|has not been used|is disabled/i.test(body) ? "（Google Cloud で Text-to-Speech を有効にしていない）"
        : /billing/i.test(body) ? "（Google Cloud の請求先が付いていない）" : "";
      throw new Error(`Google が声を作れませんでした ${r.status}${hint}：${String(msg).slice(0, 300)}`);
    }
    const audio = JSON.parse(body)?.audioContent;
    if (!audio) throw new Error("Google の返事に音声がありません");
    return b64ToBytes(audio);
  },
};

export const ENGINES: Record<string, Engine> = { google };

export function engineOf(env: Env): Engine {
  const id = String(env.VOICE_ENGINE || "google");
  const e = ENGINES[id];
  if (!e) throw new Error(`声の中身 ${id} はまだありません（あるのは ${Object.keys(ENGINES).join("・")}）`);
  return e;
}

/** 24 時間より古い声を消す（1 回に 100 件まで・失敗しても声づくりは止めない） */
async function tidy(bucket: R2Bucket, now: number): Promise<number> {
  try {
    const list = await bucket.list({ prefix: VOICE_PREFIX, limit: 100 });
    const old = list.objects.filter((o) => now - o.uploaded.getTime() > VOICE_KEEP_MS).map((o) => o.key);
    if (old.length) await bucket.delete(old);
    return old.length;
  } catch { return 0; }
}

export async function speak(env: Env, a: { text: string; voice?: string; speed?: number }) {
  const text = checkText(a.text);
  const speed = clampSpeed(a.speed);
  const engine = engineOf(env);
  const wav = await engine.synth(env, text, { voice: a.voice, speed });
  const info = wavInfo(wav);
  const id = crypto.randomUUID();
  const now = Date.now();
  await env.BACKUP_BUCKET.put(`${VOICE_PREFIX}${id}.wav`, wav, {
    httpMetadata: { contentType: "audio/wav" },
    customMetadata: { engine: engine.id, voice: a.voice || engine.defaultVoice, chars: String([...text].length) },
  });
  const removed = await tidy(env.BACKUP_BUCKET, now);
  const { url, exp } = await voiceUrl(String(env.MCP_SERVER_SECRET || ""), id, now);
  return {
    ok: true,
    住所: url,
    秒: info.seconds,
    srt_の長さ: `00:00:00,000 --> ${srtTime(info.seconds)}`,
    文字数: [...text].length,
    中身: engine.label,
    声: a.voice || engine.defaultVoice,
    速さ: speed,
    形: `WAV ${info.sampleRate}Hz ${info.bits}bit`,
    期限: new Date(exp * 1000).toISOString(),
    取り方: `curl -sSf -o voice.wav '${url}'`,
    ...(removed ? { 古い声を消した: removed } : {}),
  };
}

/** voice.shia2n.jp の入口。/v/<id>/<exp>/<sig>.wav の声だけを返し、ほかは何も返さない */
export async function handleVoice(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method Not Allowed", { status: 405 });
  const p = parseVoicePath(new URL(request.url).pathname);
  if (!p || !(await checkVoicePath(String(env.MCP_SERVER_SECRET || ""), p))) return new Response("Not Found", { status: 404 });
  const obj = await env.BACKUP_BUCKET.get(`${VOICE_PREFIX}${p.id}.wav`);
  if (!obj) return new Response("Not Found", { status: 404 });
  return new Response(request.method === "HEAD" ? null : obj.body, {
    headers: { "Content-Type": "audio/wav", "Content-Length": String(obj.size), "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3000" },
  });
}

export function isVoiceHost(hostname: string): boolean {
  return hostname === VOICE_HOST;
}

export function registerVoiceTools(server: McpServer, env: Env) {
  server.tool("voice__speak",
    `台本の 1 文から声（音声）を作り、取りに行く住所と長さ（秒）を返す（v1.160.0）。音声そのものはチャットに流さない。返った 取り方 の 1 行を作業場で実行すると voice.wav が届く（住所は 1 時間で切れる・作業場の出口に voice.shia2n.jp を足してあること）。秒 はそのまま .srt の 1 行の長さに使う。1 回に渡すのは 1 文（${TEXT_MAX} 字まで）。voice を省くと中身の決まりの声（Chirp 3 HD は ja-JP-Chirp3-HD-Kore）、speed は 0.5〜2.0（省略 1.0）。戻り値: { ok, 住所, 秒, srt_の長さ, 文字数, 中身, 声, 速さ, 形, 期限, 取り方 }`,
    {
      text: z.string().min(1).max(2000),
      voice: z.string().regex(/^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9-]+$/).max(80).optional(),
      speed: z.number().min(0.5).max(2).optional(),
    },
    async (a) => {
      try { return asMcpTextResult(await speak(env, a)); }
      catch (e) { return asMcpTextResult({ ok: false, message: String((e as Error)?.message || e).slice(0, 500) }); }
    });
}
