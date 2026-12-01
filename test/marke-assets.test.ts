// v1.155.0：マーケくんの実績・メディアの画像の窓口。走らせ方：esbuild で束ねてから node --test
import test from "node:test";
import assert from "node:assert/strict";
import { materialUrl, viewUrl, parseAssetPath, checkSig, canPublish, handleMarkeAsset } from "../src/marke-assets.js";
import { okMaterialUrl, ORIGIN } from "../src/slides.js";
import { resultItems } from "../src/slides-pick-http.js";

const ID = "11111111-2222-3333-4444-555555555555";
const env = (rows: Record<string, any[]> = {}, objs: Record<string, string> = {}) => ({
  MCP_SERVER_SECRET: "s3cret", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k",
  MARKE_BUCKET: { get: async (k: string) => (k in objs ? { body: objs[k], httpMetadata: { contentType: "image/png" } } : null) },
  __rows: rows,
}) as any;

test("素材の住所は署名が合えば通り、書き換えると通らない", async () => {
  const e = env();
  const u = await materialUrl(e, ORIGIN, "r", ID);
  const a = parseAssetPath(new URL(u).pathname)!;
  assert.equal(a.view, false); assert.equal(a.id, ID);
  assert.equal(await checkSig(e, a), true);
  assert.equal(await checkSig({ ...e, MCP_SERVER_SECRET: "other" }, a), false);
  assert.equal(await checkSig(e, { ...a, k: "m" }), false);
  assert.equal(okMaterialUrl(u, e.SUPABASE_URL), true);
});

test("見るだけの住所は 1 時間で切れ、素材には入らない", async () => {
  const e = env(); const now = Date.UTC(2026, 11, 1, 6);
  const u = await viewUrl(e, ORIGIN, "r", ID, now);
  const a = parseAssetPath(new URL(u).pathname)!;
  assert.equal(a.view, true);
  assert.equal(await checkSig(e, a, now + 1000), true);
  assert.equal(await checkSig(e, a, now + 3601 * 1000), false);
  assert.equal(okMaterialUrl(u, e.SUPABASE_URL), false);
  assert.equal(parseAssetPath("/slides/marke/r/not-a-uuid/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"), null);
});

test("載せてよい範囲：name と anon だけ。anon は名前を出さない", () => {
  assert.equal(canPublish({ publish: "anon" }), true);
  assert.equal(canPublish({ publish: "unknown" }), false);
  assert.equal(canPublish({ publish: "no" }), false);
  const it = resultItems([{ id: ID, title: "月30万", publish: "anon", whose: "person", who_name: "山田", checked: true }, { id: "2", title: "x", publish: "name", whose: "person", who_name: "佐藤", checked: true }]);
  assert.equal(it[0].meta.includes("山田"), false);
  assert.equal(it[0].meta.includes("名前は伏せる"), true);
  assert.equal(it[1].meta.includes("佐藤さん"), true);
});

test("窓口：載せてよくない行・つないでいないときは返さない", async () => {
  const realFetch = globalThis.fetch;
  let rows: any[] = [];
  (globalThis as any).fetch = async () => new Response(JSON.stringify(rows), { status: 200 });
  try {
    const e = env({}, { "results/a.png": "PNG" });
    const u = await materialUrl(e, ORIGIN, "r", ID);
    rows = [{ id: ID, publish: "unknown", r2_key: "results/a.png", content_type: "image/png" }];
    assert.equal((await handleMarkeAsset(new Request(u), e)).status, 404);
    rows = [{ id: ID, publish: "anon", r2_key: "results/a.png", content_type: "image/png" }];
    const ok = await handleMarkeAsset(new Request(u), e);
    assert.equal(ok.status, 200); assert.equal(await ok.text(), "PNG");
    const v = await viewUrl(e, ORIGIN, "r", ID);
    rows = [{ id: ID, publish: "unknown", r2_key: "results/a.png", content_type: "image/png" }];
    assert.equal((await handleMarkeAsset(new Request(v), e)).status, 200);
    assert.equal((await handleMarkeAsset(new Request(u), { ...e, MARKE_BUCKET: undefined })).status, 503);
    assert.equal((await handleMarkeAsset(new Request(u + "x"), e)).status, 404);
  } finally { globalThis.fetch = realFetch; }
});
