// v1.154.0：思考整理くんの 1 枚の指定。走らせ方：esbuild で束ねてから node --test
import test from "node:test";
import assert from "node:assert/strict";
import { normSpec, pinsOf, deckOf, checkPlanAgainstPins, specLabel, FIG_NAMES } from "../src/slide-spec.js";
import { toOutline, type MNodes } from "../src/mindmap-core.js";
import { applyPlan, withBranchImages, refIdsOf, SKILL, layoutsUsed, type Deck } from "../src/slides.js";
import { resultItems, mapImageItems, parseAddBody } from "../src/slides-pick-http.js";

const SB = "https://x.supabase.co";
const tree = (): MNodes => ({
  r: { id: "r", text: "講座", children: ["a", "c"], parent: null, slide: { v: 2, role: "表紙" }, deck: { tone: "52b6618e" } } as any,
  a: { id: "a", text: "はじめに", children: ["a1", "a2"], parent: "r" },
  a1: { id: "a1", text: "質問", children: ["a1x"], parent: "a", slide: { v: 2, role: "本題", fig: "並列", say: "挙手ボードに", mats: [{ k: "swipe", t: "失敗3つ", id: "11111111-2222-3333-4444-555555555555" }, { k: "map", t: "図", img: `${SB}/storage/v1/object/public/mindmap/u/a.png` }, { k: "drive", t: "https://drive.google.com/x", url: "https://drive.google.com/x" }] } } as any,
  a1x: { id: "a1x", text: "①X", children: [], parent: "a1", img: { path: "u/b.png" } } as any,
  a2: { id: "a2", text: "目次", children: [], parent: "a", slide: { type: "比較", design: "画像：おまかせ" } } as any,
  c: { id: "c", text: "章", children: [], parent: "r", slide: { v: 2, role: "章の表紙", bar: true } } as any,
});

test("印はマップの上から下の順に番号が付き、古い形（便 12）も新しい形に直る", () => {
  const p = pinsOf("r", tree());
  assert.deepEqual(p.map(x => [x.no, x.node_id, x.役割, x.図の型 || ""]), [[1, "r", "表紙", ""], [2, "a1", "本題", "並列"], [3, "a2", "本題", "対比"], [4, "c", "章の表紙", ""]]);
  assert.equal(p[2].指示, "デザイン：画像：おまかせ");
  assert.equal(p[3].進み具合の帯, true);
  assert.equal(p[1].素材.length, 3);
  assert.deepEqual(deckOf("r", tree()), { tone: "52b6618e" });
});

test("形の変な印は読まない・図の型は本題のときだけ・素材は決まった種類だけ", () => {
  assert.equal(normSpec(null), null);
  assert.equal(normSpec({}), null);
  const s = normSpec({ v: 2, role: "目次", fig: "並列", mats: [{ k: "evil", t: "x" }, { k: "research", t: "調べる" }, { k: "map", t: "x", img: "http://bad" }] })!;
  assert.equal(s.fig, undefined);
  assert.deepEqual(s.mats.map(m => m.k), ["research", "map"]);
  assert.equal(s.mats[1].img, undefined);
  assert.equal(normSpec({ v: 2, role: "なぞ" })!.role, "本題");
  assert.equal(specLabel({ role: "本題", fig: "数字のグラフ", sub: "時系列", mats: [] }), "本題・時系列のグラフ");
  assert.equal(specLabel({ role: "本題", mats: [] }), "本題・おまかせ");
});

test("箇条書きには番号つきの 1枚の指定 が出る（枝から下だけ読んでも番号はマップ全体のまま）", () => {
  const out = toOutline("r", tree(), "a", SB);
  assert.match(out, /1枚の指定: 2枚目 ／ 本題・並列 ／ 指示 挙手ボードに ／ 素材 お手本くん「失敗3つ」/);
  assert.match(out, /1枚の指定: 3枚目 ／ 本題・対比/);
});

test("台本が印と合わなければ直すところを返す。印が無ければ確かめない", () => {
  const pins = pinsOf("r", tree());
  assert.deepEqual(checkPlanAgainstPins([], [{ role: "本題" }]), []);
  assert.deepEqual(checkPlanAgainstPins(pins.filter(p => p.古い形), [{ role: "表紙" }]), [], "古い形だけなら確かめない");
  const good = [{ role: "表紙", node_ids: ["r"] }, { role: "本題", fig: "並列", node_ids: ["a1", "a1x"] }, { role: "図解", fig: "対比", node_ids: ["a2"] }, { role: "章", node_ids: ["c"] }];
  assert.deepEqual(checkPlanAgainstPins(pins, good), []);
  const bad = checkPlanAgainstPins(pins, [{ role: "表紙", node_ids: ["r"] }, { role: "まとめ", fig: "表", node_ids: ["a2"] }]);
  assert.ok(bad.some(e => e.includes("印は 4 本、台本は 2 枚")));
  assert.ok(bad.some(e => e.startsWith("2枚目：node_ids")));
  assert.ok(bad.some(e => e.startsWith("2枚目：役割は「本題」")));
  assert.ok(bad.some(e => e.startsWith("2枚目：図の型は「並列」")));
});

test("印の素材：お手本くんは id から画像、思考整理くんは仕組みの置き場の画像だけ、ドライブは入れない", () => {
  const nodes = tree();
  assert.deepEqual(refIdsOf(nodes), ["11111111-2222-3333-4444-555555555555"]);
  const sw = new Map([["11111111-2222-3333-4444-555555555555", { id: "1", title: "失敗3つ", image: `${SB}/storage/v1/object/public/swipe/s.png` }]]);
  const [p] = withBranchImages([{ node_ids: ["a1"], materials: [] }], nodes, SB, sw);
  const urls = p.materials!.map(m => m.url);
  assert.ok(urls.includes(`${SB}/storage/v1/object/public/swipe/s.png`));
  assert.ok(urls.includes(`${SB}/storage/v1/object/public/mindmap/u/a.png`));
  assert.ok(urls.includes(`${SB}/storage/v1/object/public/mindmap/u/b.png`));
  assert.ok(!urls.some(u => u.includes("drive.google")));
});

test("台本に図の型が残り、図の型が変わった枚は描き直しになる", () => {
  const base: Deck = { v: 1, id: "11111111-2222-3333-4444-555555555555", title: "t", map_id: "m", map_url: "u", tone: { name: "x", rules: "", anchors: [] }, status: "plan", slides: [], created_at: "a", updated_at: "a", log: [] };
  let d = applyPlan(base, [{ role: "本題", fig: "並列", title: "A", body: "", visual: "", node_ids: [], materials: [] }], true);
  assert.equal(d.slides[0].fig, "並列");
  d.slides[0].image = { file: "f", url: "u", v: 1, at: "t" }; d.slides[0].state = "drawn";
  d = applyPlan(d, [{ role: "本題", fig: "対比", title: "A", body: "", visual: "", node_ids: [], materials: [] }], true);
  assert.equal(d.slides[0].state, "plan");
  assert.deepEqual(layoutsUsed({ ...d, slides: [{ ...d.slides[0], fig: "左に問い" }] }, [{ id: "1", name: "左に問い", group: "比べる", images: [], rules: "", at: "" }]).map(l => l.name), ["左に問い"]);
});

test("スキルに 17 の図の型と 1 枚の指定の決まりが入っている", () => {
  assert.equal(FIG_NAMES.length, 17);
  for (const f of FIG_NAMES) assert.ok(SKILL.includes(`${f}＝`), f);
  assert.match(SKILL, /v2\.7/); assert.match(SKILL, /1枚の指定/);
});

test("マーケくんの実績は載せてよい行だけ・マップの画像は枝ごと", () => {
  const items = resultItems([{ id: 1, title: "30万", publish: "unknown" }, { id: 2, title: "3000人", publish: "anon", whose: "person", checked: false }, { id: 3, title: "100万", publish: "name", whose: "me", checked: true }]);
  assert.deepEqual(items.map(i => [i.id, i.publish, i.meta]), [["2", "anon", "生徒・お客さんの実績・名前は伏せる・数字はまだ確かめていない"], ["3", "name", "自分の実績"]]);
  const m = mapImageItems([{ id: "m1", title: "地図", root: "r", nodes: tree() }], SB);
  assert.deepEqual(m.map(x => x.id), ["m1:a1x"]);
});

test("棚に足す中身は決まった欄だけ受ける", () => {
  assert.deepEqual(parseAddBody(JSON.stringify({ op: "add_layout", name: " 左に問い ", group: "比べる", swipe_id: "11111111-2222-3333-4444-555555555555" })), { op: "add_layout", name: "左に問い", group: "比べる", swipe_id: "11111111-2222-3333-4444-555555555555" });
  assert.throws(() => parseAddBody(JSON.stringify({ op: "add_layout", name: "x", group: "なぞ", image_url: "https://a" })), /何を見せる/);
  assert.throws(() => parseAddBody(JSON.stringify({ op: "add_tone", name: "x" })), /見本/);
  assert.throws(() => parseAddBody(JSON.stringify({ op: "add_tone", name: "x", image_url: "https://a", evil: 1 })), /invalid_body/);
});
