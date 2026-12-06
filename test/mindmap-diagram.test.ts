import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDiagram, diagramToText, mergeDiagram, normDiagram, diagramText, nodeRef, dropMissingBranches } from "../src/mindmap-diagram.ts";

const SAMPLE = readFileSync(new URL("./fixtures/diagram-video-flow.txt", import.meta.url), "utf8");

test("見本の図（動画制作の流れ v1）を読む：付箋 5・図形 17・矢印 17", () => {
  const r = parseDiagram(SAMPLE);
  assert.ok(r.ok, r.ok ? "" : r.message);
  if (!r.ok) return;
  assert.deepEqual(r.warnings, []);
  const d = r.diagram;
  assert.equal(d.items.filter((i) => i.k === "note").length, 5);
  assert.equal(d.items.filter((i) => i.k !== "note").length, 17);
  assert.equal(d.items.filter((i) => i.k === "group").length, 3);
  assert.equal(d.items.filter((i) => i.k === "diamond").length, 4);
  assert.equal(d.edges.length, 17);
  assert.equal(d.edges.filter((e) => e.t).length, 8);
  assert.equal(d.edges.filter((e) => e.dash).length, 4);
  assert.equal(d.edges.find((e) => e.t === "直す")?.c, "red");
  assert.equal(d.items.find((i) => i.id === "voice")?.dash, true);
  assert.equal(d.items.find((i) => i.id === "j2")?.w, 260);
  assert.equal(d.items.filter((i) => i.g === "prep").length, 8);
  assert.match(d.items.find((i) => i.id === "s1")!.t, /^① 企画\n決める/);
});

test("文章にして読み直すと同じ形になる", () => {
  const r = parseDiagram(SAMPLE); assert.ok(r.ok); if (!r.ok) return;
  const again = parseDiagram(diagramToText(r.diagram)); assert.ok(again.ok); if (!again.ok) return;
  assert.deepEqual(again.diagram, r.diagram);
});

test("読めない行と、無い物への矢印は知らせる", () => {
  const r = parseDiagram("四角 a: A\n四角 a: 2回目\nなにか変な行\na -> z\n四角 b 金色: B");
  assert.ok(r.ok); if (!r.ok) return;
  assert.equal(r.diagram.items.length, 2);
  assert.equal(r.diagram.edges.length, 0);
  assert.equal(r.warnings.length, 4);
});

test("JSON の形もそのまま受ける・空は断る", () => {
  const r = parseDiagram(JSON.stringify({ items: [{ id: "a", k: "rect", t: "A" }, { id: "b", k: "note", t: "B" }], edges: [{ a: "a", b: "b" }] }));
  assert.ok(r.ok); if (!r.ok) return;
  assert.equal(r.diagram.edges[0].id, "a-b");
  assert.equal(parseDiagram("").ok, false);
  assert.equal(parseDiagram("# だけ").ok, false);
});

test("書き直し：動かした場所を残し、Naoki の直した字は Claude が同じ字を渡したときだけ残す", () => {
  const prev = normDiagram({
    items: [{ id: "a", k: "rect", t: "Naoki の字", ed: true, t0: "元の字" }, { id: "b", k: "rect", t: "B", ed: true, t0: "B0" }, { id: "c", k: "rect", t: "C" }],
    edges: [{ a: "a", b: "b", t: "Naoki", ed: true, t0: "OK" }],
    pos: { a: [10, 20], c: [30, 40] },
  })!;
  const next = normDiagram({ items: [{ id: "a", k: "rect", t: "元の字" }, { id: "b", k: "rect", t: "Claude が変えた" }], edges: [{ a: "a", b: "b", t: "OK" }] })!;
  const m = mergeDiagram(prev, next);
  assert.equal(m.diagram.items[0].t, "Naoki の字");
  assert.equal(m.diagram.items[0].ed, true);
  assert.equal(m.diagram.items[1].t, "Claude が変えた");
  assert.equal(m.diagram.items[1].ed, undefined);
  assert.equal(m.diagram.edges[0].t, "Naoki");
  assert.deepEqual(m.diagram.pos, { a: [10, 20] });
  assert.deepEqual(m.kept.sort(), ["a", "a-b"]);
  assert.deepEqual(m.overwritten, ["b"]);
  assert.deepEqual(mergeDiagram(prev, next, false).diagram.pos, {});
});

test("形の確かめ：囲みの入れ子・無い囲み・同じ物への矢印は外す", () => {
  const d = normDiagram({ items: [{ id: "g", k: "group", t: "G", g: "h" }, { id: "h", k: "group", t: "H" }, { id: "a", k: "rect", t: "A", g: "x" }, { id: "b", k: "pie", t: "?" }], edges: [{ a: "a", b: "a" }], pos: { a: [1, 2], zz: [3, 4] } })!;
  assert.equal(d.items.length, 3);
  assert.equal(d.items[0].g, undefined);
  assert.equal(d.items[2].g, undefined);
  assert.equal(d.edges.length, 0);
  assert.deepEqual(d.pos, { a: [1, 2] });
  assert.equal(diagramText(d), "G\nH\nA");
});

test("便 2：枝とつなぐ矢印（枝:id）を読み書きし、枝どうし・無い枝は飛ばす", () => {
  const r = parseDiagram("四角 a: A\n付箋 b: B\n枝:nab12cd34 -> a 橙: この枝\nb --> 枝：nzz\nn:n1 -> 枝:n2\n枝:nq -> zz");
  assert.ok(r.ok); if (!r.ok) return;
  assert.deepEqual(r.diagram.edges.map((e) => [e.a, e.b, e.t ?? "", e.c ?? "", !!e.dash]), [
    ["n:nab12cd34", "a", "この枝", "orange", false],
    ["b", "n:nzz", "", "", true],
  ]);
  assert.equal(r.warnings.length, 2);
  assert.equal(nodeRef("n:nab12cd34"), "nab12cd34");
  const text = diagramToText(r.diagram);
  assert.match(text, /^枝:nab12cd34 -> a 橙: この枝$/m);
  const again = parseDiagram(text); assert.ok(again.ok); if (!again.ok) return;
  assert.deepEqual(again.diagram, r.diagram);
  const d = again.diagram;
  const out = dropMissingBranches(d, (id) => id === "nab12cd34");
  assert.equal(out.length, 1);
  assert.deepEqual(d.edges.map((e) => e.a), ["n:nab12cd34"]);
});

test("便 2 の確かめ：get_diagram が返した Naoki の字のまま書き直しても、直した印は残る", () => {
  const prev = normDiagram({ items: [{ id: "a", k: "rect", t: "Naoki の字", ed: true, t0: "Claude の字" }], edges: [{ a: "a", b: "n:nx", t: "Naoki 矢印", ed: true, t0: "" }] })!;
  const again = parseDiagram(diagramToText(prev)); assert.ok(again.ok); if (!again.ok) return;
  const m = mergeDiagram(prev, again.diagram);
  assert.deepEqual(m.overwritten, []);
  assert.deepEqual(m.diagram.items[0], { id: "a", k: "rect", t: "Naoki の字", ed: true, t0: "Claude の字" });
  assert.equal(m.diagram.edges[0].ed, true);
});

/* 2026-12-06 便 3A：Naoki が画面で足した物（by:"n"）は、行を省いても消えない。「削除: id」で消える */
test("Naoki が足した物は省いても残り、削除: で消える", () => {
  const prev = normDiagram({ dir: "TB", items: [{ id: "a", k: "rect", t: "A" }, { id: "n1", k: "note", t: "Naoki のメモ", by: "n" }, { id: "n2", k: "rect", t: "Naoki の箱", by: "n" }], edges: [{ id: "x", a: "a", b: "n2" }], pos: { n1: [10, 20], n2: [30, 40] } })!;
  assert.equal(prev.items.find((i) => i.id === "n1")!.by, "n");
  const p = parseDiagram("四角 a: A2\n四角 b: B\n削除: n1");
  assert.ok(p.ok); if (!p.ok) return;
  assert.deepEqual(p.del, ["n1"]);
  const m = mergeDiagram(prev, p.diagram, true, p.del);
  const ids = m.diagram.items.map((i) => i.id);
  assert.ok(ids.includes("n2"), "省いた Naoki の物は残る");
  assert.ok(!ids.includes("n1"), "削除: に書いた物は消える");
  assert.deepEqual(m.keptMine, ["n2"]); assert.deepEqual(m.deleted, ["n1"]);
  assert.deepEqual(m.diagram.pos.n2, [30, 40]);
  assert.ok(m.diagram.edges.some((e) => e.a === "a" && e.b === "n2"), "残した物につながる矢印も残る");
  assert.ok(diagramToText(m.diagram).startsWith("# Naoki が画面で足した物：n2"));
});
test("同じ id の行があれば Naoki の印を引き継ぐ・削除だけの書き直し", () => {
  const prev = normDiagram({ items: [{ id: "n1", k: "note", t: "メモ", by: "n" }] })!;
  const p = parseDiagram("付箋 n1 黄: メモを直した"); assert.ok(p.ok); if (!p.ok) return;
  assert.equal(mergeDiagram(prev, p.diagram, true, p.del).diagram.items[0].by, "n");
  const q = parseDiagram("削除: n1"); assert.ok(q.ok); if (!q.ok) return;
  const m = mergeDiagram(prev, q.diagram, true, q.del);
  assert.equal(m.diagram.items.length, 0); assert.deepEqual(m.deleted, ["n1"]);
});

/* 2026-12-06 便 3B：手書き（k:"ink"）は画面でしか作れない。Claude の行は幅・囲み・矢印だけを変え、省いても消えない */
test("手書きは形に残り、行で幅と矢印を変えられ、作れはしない", () => {
  const prev = normDiagram({ items: [{ id: "a", k: "rect", t: "A" }, { id: "g1", k: "group", t: "囲み" }, { id: "ink1", k: "ink", t: "", by: "n", img: { path: "img/1.png", w: 800, h: 400 } }, { id: "ink2", k: "ink", t: "", img: { path: "../x" } }], pos: { ink1: [5, 6] } })!;
  assert.ok(prev.items.some((i) => i.id === "ink1" && i.img?.path === "img/1.png"));
  assert.ok(!prev.items.some((i) => i.id === "ink2"), "置き場の名前が変な手書きは落とす");
  assert.ok(diagramToText(prev).includes("手書き ink1: 手書き"));
  const p = parseDiagram("四角 a: A\n囲み g1: 囲み\n手書き ink1 in:g1 幅:300: 手書き\n手書き nope: 手書き\na -> ink1: ここ"); assert.ok(p.ok); if (!p.ok) return;
  const m = mergeDiagram(prev, p.diagram, true, p.del, { mods: p.inkMods, edges: p.inkEdges });
  const ink = m.diagram.items.find((i) => i.id === "ink1")!;
  assert.equal(ink.w, 300); assert.equal(ink.g, "g1"); assert.equal(ink.img!.path, "img/1.png");
  assert.ok(m.diagram.edges.some((e) => e.a === "a" && e.b === "ink1" && e.t === "ここ"));
  assert.ok(!m.diagram.items.some((i) => i.id === "nope"));
  assert.ok(m.inkWarnings.some((w) => w.includes("nope")));
  const q = parseDiagram("四角 a: A"); assert.ok(q.ok); if (!q.ok) return;
  assert.ok(mergeDiagram(prev, q.diagram, true, q.del).diagram.items.some((i) => i.id === "ink1"), "省いても残る（Naoki の物）");
});

/* 2026-12-06 便 3C：Naoki が画面で引いた矢印（by:"n"）は、行を省いても両端があれば残り、「削除: a -> b」で消える */
test("Naoki の矢印は残り、削除: a -> b で消える", () => {
  const prev = normDiagram({ items: [{ id: "a", k: "rect", t: "A" }, { id: "b", k: "rect", t: "B" }, { id: "c", k: "rect", t: "C" }], edges: [{ id: "e1", a: "a", b: "b" }, { id: "e2", a: "b", b: "c", by: "n", t: "なぜ" }] })!;
  assert.equal(prev.edges.find((e) => e.id === "e2")!.by, "n");
  assert.ok(diagramToText(prev).includes("Naoki が画面で引いた矢印：b -> c"));
  const p = parseDiagram("四角 a: A\n四角 b: B\n四角 c: C\na -> b"); assert.ok(p.ok); if (!p.ok) return;
  const m = mergeDiagram(prev, p.diagram, true, p.del);
  assert.ok(m.diagram.edges.some((e) => e.a === "b" && e.b === "c" && e.by === "n" && e.t === "なぜ"));
  const p2 = parseDiagram("四角 a: A\n四角 b: B\na -> b"); assert.ok(p2.ok); if (!p2.ok) return;
  assert.ok(!mergeDiagram(prev, p2.diagram, true, p2.del).diagram.edges.some((e) => e.b === "c"), "相手が無くなれば残さない");
  const p3 = parseDiagram("四角 a: A\n四角 b: B\n四角 c: C\na -> b\n削除: b -> c"); assert.ok(p3.ok); if (!p3.ok) return;
  const m3 = mergeDiagram(prev, p3.diagram, true, p3.del);
  assert.ok(!m3.diagram.edges.some((e) => e.b === "c")); assert.ok(m3.deleted.includes("b->c"));
  const p4 = parseDiagram("四角 a: A\n四角 b: B\n四角 c: C\nb -> c 赤"); assert.ok(p4.ok); if (!p4.ok) return;
  const e4 = mergeDiagram(prev, p4.diagram, true, p4.del).diagram.edges.find((e) => e.b === "c")!;
  assert.equal(e4.by, "n"); assert.equal(e4.c, "red");
});
