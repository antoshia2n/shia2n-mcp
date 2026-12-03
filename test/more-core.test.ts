// v1.158.0：奥の口の計算。走らせ方：esbuild で束ねてから node --test
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, argsOf, findTools, isFront, nearNames, summaryOf, type ToolInfo } from "../src/more-core.js";

const T = (name: string, description: string, props: string[] = [], required: string[] = []): ToolInfo => ({
  name, description, schema: { properties: Object.fromEntries(props.map((p) => [p, {}])), required },
});
const ALL: ToolInfo[] = [
  T("anken__search", "案件くんの LINE・議事録を言葉で探す。戻り値は…", ["q", "case_id"], ["q"]),
  T("anken__list_cases", "案件の一覧を返す。", []),
  T("slides__start", "スライドの台帳を始める。思考整理くんのマップから。", ["map_id"], ["map_id"]),
  T("slides__put_image", "描いた 1 枚の画像をファイルのまま書き戻す。", ["deck_id", "no", "file"], ["deck_id", "no", "file"]),
  T("recipes__get", "レシピを読む。", ["name"], ["name"]),
  T("more__find", "奥の口"),
];

test("一覧に残すのは毎日使う道具の頭と奥の口だけ", () => {
  for (const n of ["ai_log__add", "manager__list", "haAku__get_home", "taskmaster__add_task", "content_os__get_post", "github__open_pr", "more__call"]) assert.equal(isFront(n), true, n);
  for (const n of ["anken__search", "slides__start", "b__tools", "recipes__get", "haaku__x", "inbox_review_assist"]) assert.equal(isFront(n), false, n);
  assert.equal(appOf("content_os__get_post"), "content_os");
  assert.equal(appOf("inbox_review_assist"), "inbox_review_assist");
});

test("何も渡さなければアプリの並び（奥の口自身は出さない）", () => {
  const r: any = findTools(ALL, {});
  assert.deepEqual(r.アプリ.map((a: any) => [a.app, a.本数]), [["anken", 2], ["slides", 2], ["recipes", 1]]);
});

test("言葉は全部を含むものだけ・名前に当たるほうが上・3 本以下は全文と引数の形", () => {
  const r: any = findTools(ALL, { query: "画像 書き戻す" });
  assert.equal(r.count, 1);
  assert.equal(r.items[0].name, "slides__put_image");
  assert.ok(r.items[0].引数の形.properties.deck_id);
  const r2: any = findTools(ALL, { query: "案件" });
  assert.deepEqual(r2.items.map((i: any) => i.name), ["anken__list_cases", "anken__search"]);
});

test("4 本以上は短い説明と引数の名前だけ・limit で切って残りを数える", () => {
  const many = Array.from({ length: 6 }, (_, i) => T(`x__t${i}`, `道具 ${i} の説明。続き`, ["a", "b"], ["a"]));
  const r: any = findTools(many, { app: "x", limit: 4 });
  assert.equal(r.count, 6);
  assert.equal(r.残り, 2);
  assert.deepEqual(r.items[0], { name: "x__t0", 説明: "道具 0 の説明。", 引数: "a（必須）・b" });
});

test("名前で 1 本・無い名前は近い道具を返す", () => {
  const r: any = findTools(ALL, { name: "recipes__get" });
  assert.equal(r.items[0].説明, "レシピを読む。");
  const r2: any = findTools(ALL, { name: "slides__put_imgs" });
  assert.equal(r2.ok, false);
  assert.equal(r2.近い道具[0], "slides__put_image");
  assert.deepEqual(nearNames(ALL, "more__find"), []);
});

test("短い説明と引数の並び", () => {
  assert.equal(summaryOf("一文目。二文目。"), "一文目。");
  assert.equal(summaryOf("a".repeat(200), 10).length, 10);
  assert.equal(argsOf({ properties: {} }), "（引数なし）");
  assert.equal(argsOf(null), "（引数なし）");
});
