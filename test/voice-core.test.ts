// v1.160.0：声を作る道具。走らせ方：esbuild で束ねてから node --test
import test from "node:test";
import assert from "node:assert/strict";
import { wavInfo, ensureWav, checkStyle, checkText, clampSpeed, srtTime, voiceUrl, parseVoicePath, checkVoicePath, VOICE_TTL_SEC } from "../src/voice-core.js";
import { speak, handleVoice, ENGINES, engineOf, projectOf, gemini38Body, audioOfCandidates } from "../src/voice.js";
import { isFront } from "../src/more-core.js";

/** 24kHz・16bit・1ch の無音の WAV（秒数ぶん） */
function wav(sec: number, rate = 24000): Uint8Array {
  const n = Math.round(sec * rate) * 2, b = new Uint8Array(44 + n), dv = new DataView(b.buffer);
  const w = (o: number, s: string) => [...s].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  w(0, "RIFF"); dv.setUint32(4, 36 + n, true); w(8, "WAVE");
  w(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, "data"); dv.setUint32(40, n, true);
  return b;
}

test("WAV の長さを秒で出す（data の長さが壊れていても残りで数える）", () => {
  assert.equal(wavInfo(wav(2.5)).seconds, 2.5);
  const broken = wav(1.2); new DataView(broken.buffer).setUint32(40, 0xffffffff, true);
  assert.equal(wavInfo(broken).seconds, 1.2);
  assert.throws(() => wavInfo(new Uint8Array(20)));
});

test("文の確かめ・速さ・.srt の時刻", () => {
  assert.equal(checkText("  こんにちは\n世界 "), "こんにちは 世界");
  assert.throws(() => checkText("   "));
  assert.throws(() => checkText("あ".repeat(301)));
  assert.equal(clampSpeed(undefined), 1); assert.equal(clampSpeed(3), 2); assert.equal(clampSpeed(0.3), 0.5);
  assert.equal(srtTime(3.456), "00:00:03,456"); assert.equal(srtTime(3725.5), "01:02:05,500");
});

test("声の住所は 1 時間で切れ、書き換えると通らない", async () => {
  const now = Date.UTC(2026, 11, 4, 3);
  const id = "11111111-2222-4333-8444-555555555555";
  const { url, exp } = await voiceUrl("s3cret", id, now);
  assert.match(url, /^https:\/\/voice\.shia2n\.jp\/v\//);
  const p = parseVoicePath(new URL(url).pathname)!;
  assert.equal(p.id, id); assert.equal(p.exp, exp);
  assert.equal(await checkVoicePath("s3cret", p, now), true);
  assert.equal(await checkVoicePath("other", p, now), false);
  assert.equal(await checkVoicePath("s3cret", p, now + (VOICE_TTL_SEC + 1) * 1000), false);
  assert.equal(await checkVoicePath("s3cret", { ...p, exp: p.exp + 86400 }, now), false);
  assert.equal(parseVoicePath("/mcp"), null);
});

function fakeEnv() {
  const store = new Map<string, { bytes: Uint8Array; uploaded: Date }>();
  store.set("voice/old.wav", { bytes: wav(0.1), uploaded: new Date(Date.now() - 2 * 86400e3) });
  const bucket = {
    put: async (k: string, v: Uint8Array) => { store.set(k, { bytes: v, uploaded: new Date() }); },
    get: async (k: string) => { const o = store.get(k); return o ? { body: o.bytes, size: o.bytes.length } : null; },
    list: async () => ({ objects: [...store].map(([key, o]) => ({ key, uploaded: o.uploaded })) }),
    delete: async (ks: string[]) => { ks.forEach((k) => store.delete(k)); },
  };
  return { env: { MCP_SERVER_SECRET: "s3cret", VOICE_ENGINE: "fake", BACKUP_BUCKET: bucket } as any, store };
}

test("1 文から声を作り、住所から同じ声が取れる・古い声は消える", async () => {
  let got = "";
  ENGINES.fake = { id: "fake", label: "試し", defaultVoice: "ja-JP-Test-A", synth: async (_e, t) => { got = t; return wav(1.75); } };
  const { env, store } = fakeEnv();
  const r: any = await speak(env, { text: "今日は 声の 試しです。" });
  assert.equal(got, "今日は 声の 試しです。");
  assert.equal(r.秒, 1.75); assert.equal(r.srt_の長さ, "00:00:00,000 --> 00:00:01,750");
  assert.equal(r.古い声を消した, 1); assert.equal(store.has("voice/old.wav"), false);
  assert.ok(JSON.stringify(r).length < 800, "チャットに流れる量は短く");
  const res = await handleVoice(new Request(r.住所), env);
  assert.equal(res.status, 200); assert.equal(res.headers.get("Content-Type"), "audio/wav");
  assert.equal(wavInfo(new Uint8Array(await res.arrayBuffer())).seconds, 1.75);
  assert.equal((await handleVoice(new Request("https://voice.shia2n.jp/mcp"), env)).status, 404);
  assert.equal((await handleVoice(new Request(r.住所.replace(/.{5}\.wav$/, "AAAAA.wav")), env)).status, 404);
});

test("道具は一覧に出さず奥の口から", () => {
  assert.equal(isFront("voice__speak"), false);
});

test("頭の無い音に WAV の頭を付ける・話し方の指示の確かめ", () => {
  const pcm = new Uint8Array(48000); // 24kHz・16bit で 1 秒
  assert.equal(wavInfo(ensureWav(pcm)).seconds, 1);
  const w = wav(0.5); assert.equal(ensureWav(w), w);
  assert.equal(checkStyle("  "), undefined);
  assert.equal(checkStyle(" 低めの声で\n知的に "), "低めの声で 知的に");
  assert.throws(() => checkStyle("あ".repeat(401)));
});

test("engine を選べ、style は gemini のときだけ渡る", async () => {
  assert.equal(engineOf({} as any).id, "chirp");
  assert.equal(engineOf({ VOICE_ENGINE: "google" } as any).id, "chirp");
  assert.equal(engineOf({} as any, "gemini").id, "gemini");
  assert.throws(() => engineOf({} as any, "eleven"));
  const seen: any[] = [];
  const real = { chirp: ENGINES.chirp, gemini: ENGINES.gemini };
  ENGINES.chirp = { ...real.chirp, synth: async (_e, _t, o) => { seen.push(["chirp", o.style]); return wav(1); } };
  ENGINES.gemini = { ...real.gemini, synth: async (_e, _t, o) => { seen.push(["gemini", o.style]); return wav(1); } };
  try {
    const { env } = fakeEnv(); delete env.VOICE_ENGINE;
    const g: any = await speak(env, { text: "問いかけです。", engine: "gemini", style: "低めの声で、知的に" });
    assert.equal(g.中身, "Gemini 2.5 Pro TTS"); assert.equal(g.声, "Charon"); assert.equal(g.話し方, "低めの声で、知的に");
    const c: any = await speak(env, { text: "普通の文です。", style: "低めの声で" });
    assert.equal(c.中身, "Google Chirp 3 HD"); assert.ok(c.注意);
    assert.deepEqual(seen, [["gemini", "低めの声で、知的に"], ["chirp", undefined]]);
  } finally { Object.assign(ENGINES, real); }
});

test("3.8 の頼み方：プロジェクト・本文・返事から音を取る", () => {
  assert.equal(projectOf("firebase-adminsdk-fbsvc@gen-lang-client-0371348401.iam.gserviceaccount.com"), "gen-lang-client-0371348401");
  assert.throws(() => projectOf("x@gmail.com"));
  const b: any = gemini38Body("文です。", "Enceladus", "低く近く");
  assert.equal(b.contents[0].parts[0].text, "文です。");
  assert.equal(b.contents[0].parts[0].speechMetadata.style, "低く近く");
  assert.equal(b.generationConfig.speechConfig.voiceConfig.voice, "Enceladus");
  assert.deepEqual(b.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal((gemini38Body("文", "Kore") as any).contents[0].parts[0].speechMetadata, undefined);
  assert.equal(audioOfCandidates({ candidates: [{ content: { parts: [{ text: "x" }, { inlineData: { mimeType: "audio/wav", data: "QUJD" } }] } }] }), "QUJD");
  assert.equal(audioOfCandidates({}), null);
  assert.equal(engineOf({} as any, "gemini38").defaultVoice, "Enceladus");
});
