import { test } from "node:test";
import assert from "node:assert/strict";
import { applySubOps, appendSubs, titleTooLong, titleLen, appendNotes, notesHead, TITLE_MAX } from "../src/taskmaster-subs.js";

let n = 0;
const nid = () => `n${++n}`;
const task = (subtasks: unknown[]) => ({ id: "src", title: "x", subtasks });

test("題名：全角も半角も 1 字・30 字までは通す・31 字で止める", () => {
  assert.equal(TITLE_MAX, 30);
  assert.equal(titleLen("メンシプ｜AIライティングでX記事をバズららせる裏側置いとく"), 30);
  assert.equal(titleTooLong("メンシプ｜AIライティングでX記事をバズららせる裏側置いとく"), null);
  const e = titleTooLong("るーみん｜UTAGE のデータをシート管理の形に整理して見せる")!;
  assert.equal(e.error, "title too long");
  assert.equal(e.字数, 31);
  assert.equal(titleTooLong(undefined), null);
  assert.equal(titleLen("  前後の空白は数えない  "), 10);
});

test("メモ：末尾に改行 1 つで足す・空なら足す文だけ・頭 200 字", () => {
  assert.equal(appendNotes("前のメモ\n\n", " 足す "), "前のメモ\n足す");
  assert.equal(appendNotes(undefined, "足す"), "足す");
  assert.equal(appendNotes("そのまま", "  "), "そのまま");
  assert.equal(notesHead("あ".repeat(201)).length, 201);
});

test("足す・名前を変える・消す（id で指す・元は変えない）", () => {
  const src = task([{ id: "a", title: "構成", done: true, est: 30 }, { id: "b", title: "図解", done: false }, { id: "c", title: "通し", done: false }]);
  const r = applySubOps(src, [
    { op: "rename", id: "a", title: "構成を決める" },
    { op: "remove", id: "b" },
    { op: "add", title: "見直し", minutes: 15 },
  ], nid);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.subtasks.map((s) => s.title), ["構成を決める", "通し", "見直し"]);
  assert.equal(r.subtasks[0].est, 30);
  assert.equal(r.subtasks[0].done, true);
  assert.equal(r.subtasks[2].est, 15);
  assert.equal(r.moving, null);
  assert.equal((src.subtasks[0] as any).title, "構成"); // 元は変えない
});

test("移す：元から外し、済みの印・見積もり・メモを持っていく", () => {
  const src = task([{ id: "a", title: "a", done: false }, { id: "b", title: "b", done: true, est: 20, memo: "m" }, { id: "c", title: "c", done: false }]);
  const r = applySubOps(src, [{ op: "move", id: "b", to_task: "dst" }, { op: "move", id: "#3", to_task: "dst" }], nid);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.subtasks.map((s) => s.id), ["a"]);
  assert.equal(r.moving!.to, "dst");
  assert.deepEqual(r.moving!.items, [{ id: "b", title: "b", done: true, est: 20, memo: "m" }, { id: "c", title: "c", done: false }]);
});

test("番号は直す前の並びで数える（消したあとにずれない）", () => {
  const r = applySubOps(task(["一", "二", "三"]), [{ op: "remove", id: "#1" }, { op: "rename", id: "#3", title: "三つ目" }], nid);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.subtasks.map((s) => s.title), ["二", "三つ目"]);
});

test("決まらないものが 1 つでもあれば何も変えない", () => {
  const src = task([{ id: "a", title: "a" }, { id: "b", title: "b" }]);
  const cases: [unknown[], RegExp][] = [
    [[{ op: "remove", id: "a" }, { op: "remove", id: "zz" }], /見つからない/],
    [[{ op: "remove", id: "a" }, { op: "rename", id: "a", title: "x" }], /2 つ/],
    [[{ op: "move", id: "a" }], /to_task が無い/],
    [[{ op: "move", id: "a", to_task: "src" }], /同じタスク/],
    [[{ op: "move", id: "a", to_task: "d1" }, { op: "move", id: "b", to_task: "d2" }], /1 つのタスクだけ/],
    [[{ op: "add", title: " " }], /title が無い/],
    [[{ op: "rename", id: "a" }], /title が無い/],
    [[{ op: "drop", id: "a" }], /使えない/],
    [[{ op: "remove", id: "#9" }], /見つからない/],
  ];
  for (const [ops, re] of cases) {
    const r = applySubOps(src, ops as any, nid);
    assert.equal(r.ok, false);
    if (r.ok) continue;
    assert.match(r.detail.join(" / "), re);
  }
});

test("移す先：後ろに足す・同じ id があれば振り直す", () => {
  const out = appendSubs({ subtasks: [{ id: "b", title: "先の b", done: false }] }, [{ id: "b", title: "移した b", done: true }, { id: "x", title: "x", done: false }], () => "new1");
  assert.deepEqual(out.map((s) => [s.id, s.title]), [["b", "先の b"], ["new1", "移した b"], ["x", "x"]]);
  assert.equal(out[1].done, true);
});

test("sub_ops を JSON の文字で受け取る（haAku の changes_json と同じ）：読めないもの・配列でないものは止める", async () => {
  const { parseSubOpsJson } = await import("../src/taskmaster-subs.js");
  const ok = parseSubOpsJson('[{"op":"remove","id":"0d7cc8a"},{"op":"move","id":"2f06781","to_task":"B"}]');
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.ops, [{ op: "remove", id: "0d7cc8a" }, { op: "move", id: "2f06781", to_task: "B" }]);
  for (const bad of ["[{op:remove}]", '{"op":"remove"}', "[1]", "[[]]", "null", JSON.stringify(Array.from({ length: 51 }, () => ({ op: "add", title: "x" })))]) {
    assert.equal(parseSubOpsJson(bad).ok, false, bad.slice(0, 20));
  }
  assert.equal(parseSubOpsJson(["配列"]).ok, false);
});
