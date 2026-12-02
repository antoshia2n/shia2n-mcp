// v1.125.0：マネージャーくんの計算。走らせ方：esbuild で束ねてから node --test
import test from "node:test";
import assert from "node:assert/strict";
import { aiOf, chatOut, chatUrl, checkPin, checkUpdate, firstState, jstShort, normState, parseChatRef, parsePinRef, pickChats, pinNo, pinOut } from "../src/manager-core.js";

test("状態：4 つの値とよくある書き方を受け、ほかは断る", () => {
  assert.equal(normState("判断待ち"), "判断待ち");
  assert.equal(normState("確認待ち"), "判断待ち");
  assert.equal(normState("done"), "閉じた");
  assert.equal(normState("完了"), "閉じた");
  assert.equal(normState("保留"), "寝かせ中");
  assert.equal(normState("In Progress"), "進行中");
  assert.equal(normState("やる気"), null);
  assert.equal(normState(""), null);
});

test("立てるとき：GPT は gpt・ほかは claude。予約タスクは最初から閉じた", () => {
  assert.equal(aiOf("GPT"), "gpt");
  assert.equal(aiOf("Claude Code"), "claude");
  assert.equal(aiOf("claude.ai"), "claude");
  assert.equal(firstState("予約タスク"), "閉じた");
  assert.equal(firstState("claude.ai"), "進行中");
});

test("チャットの指し方：番号・#番号・住所・名前の言葉", () => {
  assert.deepEqual(parseChatRef("12"), { no: 12 });
  assert.deepEqual(parseChatRef("#12"), { no: 12 });
  assert.deepEqual(parseChatRef("チャット12"), { no: 12 });
  assert.deepEqual(parseChatRef("ｃ１２"), { no: 12 }); // 全角も
  assert.deepEqual(parseChatRef(7), { no: 7 });
  assert.deepEqual(parseChatRef("https://claude.ai/chat/abc"), { url: "https://claude.ai/chat/abc" });
  assert.deepEqual(parseChatRef(" 統括  起動 "), { words: ["統括", "起動"] });
  assert.equal(parseChatRef("0"), null);
  assert.equal(parseChatRef(""), null);
});

test("ピンの指し方：12#3・12-3・12のピン3・ピンの番号だけ", () => {
  assert.deepEqual(parsePinRef("12#3"), { chat: "12", n: 3 });
  assert.deepEqual(parsePinRef("12-3"), { chat: "12", n: 3 });
  assert.deepEqual(parsePinRef("12のピン3"), { chat: "12", n: 3 });
  assert.deepEqual(parsePinRef("チャット12 ピン3"), { chat: "12", n: 3 });
  assert.deepEqual(parsePinRef("１２＃３"), { chat: "12", n: 3 });
  assert.deepEqual(parsePinRef("#3"), { chat: null, n: 3 });
  assert.deepEqual(parsePinRef("ピン3"), { chat: null, n: 3 });
  assert.equal(parsePinRef("統括のピン"), null);
  assert.equal(pinNo("3"), 3);
  assert.equal(pinNo(4), 4);
  assert.equal(pinNo("12#3"), null);
  assert.equal(pinNo("abc"), null);
});

test("ピン：題は空白をつめて 120 字まで・全文はそのまま・空は断る", () => {
  const a = checkPin("  設計の\n確定案 ", "# 見出し\n\n  本文  ");
  assert.ok(a.ok);
  if (a.ok) { assert.equal(a.title, "設計の 確定案"); assert.equal(a.body, "# 見出し\n\n  本文  "); }
  assert.equal(checkPin("", "x").ok, false);
  assert.equal(checkPin("題", "   ").ok, false);
  assert.equal(checkPin("あ".repeat(121), "x").ok, false);
  assert.equal(checkPin("題", "あ".repeat(200001)).ok, false);
});

test("書き直し：状態を言い換え・住所は https だけ・空の住所は消す・何も無ければ断る", () => {
  const a = checkUpdate({ state: "確認待ち", doing: " どちらの案で進めるか " });
  assert.deepEqual(a, { ok: true, patch: { state: "判断待ち", doing: "どちらの案で進めるか" } });
  assert.equal(checkUpdate({ state: "なぞ" }).ok, false);
  assert.equal(checkUpdate({ url: "javascript:alert(1)" }).ok, false);
  assert.deepEqual(checkUpdate({ url: "" }), { ok: true, patch: { url: null } });
  assert.equal(checkUpdate({}).ok, false);
  assert.equal(checkUpdate({ doing: "あ".repeat(201) }).ok, false);
  assert.deepEqual(chatUrl("  "), { ok: true, url: null });
});

test("名前で選ぶ：全部の言葉を含み、ピンの数が足りるものを、最後に触った順", () => {
  const rows = [
    { no: 1, name: "統括起動（日曜）", role: "統括", doing: "", pin_count: 5, touched_at: "2026-11-20T10:00:00Z" },
    { no: 2, name: "GPT・Claude のセッション管理の壁打ち", role: "統括", doing: "", pin_count: 2, touched_at: "2026-11-21T10:00:00Z" },
    { no: 3, name: "マネージャーくん 1便目", role: "開発部", doing: "", pin_count: 9, touched_at: "2026-11-21T12:00:00Z" },
  ];
  assert.deepEqual(pickChats(rows, ["統括"]).map((r) => r.no), [2, 1]);
  assert.deepEqual(pickChats(rows, ["統括"], 3).map((r) => r.no), [1]); // ピン 3 を持つのは 1 だけ
  assert.deepEqual(pickChats(rows, ["マネージャー", "1便目"]).map((r) => r.no), [3]);
  assert.deepEqual(pickChats(rows, ["なし"]), []);
});

test("返す形：日本時間・ピンの参照は 12#3", () => {
  assert.equal(jstShort("2026-11-21T11:20:24Z"), "2026-11-21 20:20");
  assert.equal(jstShort("x"), "");
  const c = chatOut({ no: 12, name: "n", ai: "gpt", state: "判断待ち", doing: "d", url: null, role: "統括", pin_count: 3, touched_at: "2026-11-21T00:00:00Z", created_at: "2026-11-20T15:00:00Z" });
  assert.equal(c.番号, 12); assert.equal(c.住所, null); assert.equal(c.作った, "2026-11-21 00:00");
  const p = pinOut({ chat_no: 12, n: 3, title: "t", body: "本文", created_at: "2026-11-21T00:00:00Z" }, { name: "n", url: "https://x" }, true);
  assert.equal(p.ピン, "12#3"); assert.equal(p.全文, "本文"); assert.equal(p.字数, 2); assert.equal(p.チャットの住所, "https://x");
  assert.equal("全文" in pinOut({ chat_no: 1, n: 1, title: "t", body: "b" }), false);
});

// v1.126.0：シアニンパネルから受ける
import { chatPageOf, checkCapture, keyHash, markerNo, newKey, transcriptOf } from "../src/manager-core.js";

test("チャットの住所：Claude と ChatGPT（GPTs・プロジェクトも）だけ。Claude Code・トップ・ほかは受けない", () => {
  assert.deepEqual(chatPageOf("https://claude.ai/chat/0b1c2d3e-aaaa-bbbb-cccc-1234567890ab?x=1#y"), { url: "https://claude.ai/chat/0b1c2d3e-aaaa-bbbb-cccc-1234567890ab", service: "claude" });
  assert.deepEqual(chatPageOf("https://chatgpt.com/c/6740aa11-2222-3333-4444-555566667777"), { url: "https://chatgpt.com/c/6740aa11-2222-3333-4444-555566667777", service: "chatgpt" });
  assert.deepEqual(chatPageOf("https://chatgpt.com/g/g-p-abc123/c/6740aa11-2222"), { url: "https://chatgpt.com/c/6740aa11-2222", service: "chatgpt" }); // v1.132.1：プロジェクトの部分は外す
  assert.deepEqual(chatPageOf("https://chatgpt.com/g/g-p-abc123-xji-shi/c/6740aa11-2222"), { url: "https://chatgpt.com/c/6740aa11-2222", service: "chatgpt" });
  assert.deepEqual(chatPageOf("https://chat.openai.com/c/6740aa11-2222")?.url, "https://chatgpt.com/c/6740aa11-2222");
  assert.equal(chatPageOf("https://claude.ai/code/session_01Hnm"), null);
  assert.equal(chatPageOf("https://claude.ai/new"), null);
  assert.equal(chatPageOf("https://chatgpt.com/"), null);
  assert.equal(chatPageOf("http://claude.ai/chat/0b1c2d3e-aaaa"), null);
  assert.equal(chatPageOf("https://evil.example/chat/0b1c2d3e-aaaa"), null);
  assert.equal(chatPageOf("not a url"), null);
});

test("台帳の印：最初の「台帳 #N」を取る（全角も）", () => {
  assert.equal(markerNo("はい。（台帳 #12）\nほかに 台帳 #3"), 12);
  assert.equal(markerNo("（台帳＃１５）"), 15);
  assert.equal(markerNo("台帳#0"), null);
  assert.equal(markerNo("帳簿 #12"), null);
});

test("受ける 1 件：往復を 1 枚にし、題が無ければ最初の発言から", () => {
  const ok = checkCapture({ url: "https://claude.ai/chat/0b1c2d3e-aaaa-bbbb", title: "設計の相談 - Claude", turns: [{ user: "こんにちは", reply: "はい（台帳 #4）" }, { user: "", reply: "" }] });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.title, "設計の相談"); assert.equal(ok.turns, 1); assert.equal(ok.service, "claude");
    assert.equal(ok.transcript, "## Naoki\nこんにちは\n\n## Claude\nはい（台帳 #4）");
  }
  const nt = checkCapture({ url: "https://chatgpt.com/c/6740aa11-2222", title: "  ", turns: [{ user: "note の題を  考えて", reply: "案です" }] });
  assert.ok(nt.ok && nt.title === "note の題を 考えて");
  assert.equal(checkCapture({ url: "https://chatgpt.com/c/6740aa11-2222", turns: [] }).ok, false);
  assert.equal(checkCapture({ url: "https://example.com", turns: [{ user: "a", reply: "b" }] }).ok, false);
  assert.equal(transcriptOf([{ user: "q", reply: "a" }], "chatgpt"), "## Naoki\nq\n\n## ChatGPT\na");
});

test("鍵：mk_ で始まる乱数・sha256 は 64 字で毎回同じ", async () => {
  const k = newKey();
  assert.match(k, /^mk_[A-Za-z0-9_-]{40,}$/);
  assert.notEqual(k, newKey());
  const h = await keyHash(k);
  assert.equal(h.length, 64);
  assert.equal(h, await keyHash(k));
});

// v1.126.2：往復を番号で足し合わせる
import { mergeTurns } from "../src/manager-core.js";
test("足し合わせ：同じ番号は置き換え・新しい番号は並びの位置へ・番号が無ければ丸ごと置き換え", () => {
  const t = (k: string, r = k) => ({ k, user: "u" + k, reply: r });
  // 長いチャットを開き直して後ろの 2 往復しか描かれていない → 前の分は残る、伸びた返事は取る、新しい往復は末尾へ
  assert.deepEqual(mergeTurns([t("a"), t("b"), t("c")], [t("c", "c2"), t("d")]).map((x) => x.k + x.reply), ["aa", "bb", "cc2", "dd"]);
  // 上へ戻って前の往復が見えた（間に新しい番号）→ 直前の番号の後ろへ
  assert.deepEqual(mergeTurns([t("a"), t("c")], [t("a"), t("b")]).map((x) => x.k), ["a", "b", "c"]);
  // 直前に知っている番号が無い → 直後にある番号の前へ
  assert.deepEqual(mergeTurns([t("c"), t("d")], [t("b"), t("c")]).map((x) => x.k), ["b", "c", "d"]);
  // 前が無い・今回に番号が無い（Claude）→ 今回の分のまま
  assert.deepEqual(mergeTurns(null, [t("a")]).map((x) => x.k), ["a"]);
  assert.deepEqual(mergeTurns([t("a"), t("b")], [{ user: "x", reply: "y" }]), [{ user: "x", reply: "y" }]);
});

/* v1.128.0（4便目） */
import { areaName, checkDone, extMayWriteArea, jstSince, rankPins, titleWords } from "../src/manager-core.ts";

test("areaName：空白をつめて 60 字まで・空は null", () => {
  assert.equal(areaName("  開発部 "), "開発部");
  assert.equal(areaName(""), null);
  assert.equal(areaName(null), null);
  assert.equal(areaName("あ".repeat(80))!.length, 60);
});

test("extMayWriteArea：手とチャットで決めた分野は上書きしない", () => {
  assert.equal(extMayWriteArea({ area: null, area_src: null }, "開発部"), true);
  assert.equal(extMayWriteArea({ area: "開発部", area_src: null }, "経営"), true); // 役割から入れた分は置き換える
  assert.equal(extMayWriteArea({ area: "開発部", area_src: "拡張" }, "開発部"), false); // 同じなら書かない
  assert.equal(extMayWriteArea({ area: "統括", area_src: "手" }, "開発部"), false);
  assert.equal(extMayWriteArea({ area: "統括", area_src: "チャット" }, "開発部"), false);
  assert.equal(extMayWriteArea({ area: null, area_src: null }, null), false);
});

test("checkDone：1〜200 字", () => {
  assert.deepEqual(checkDone("  本番に  出した "), { ok: true, text: "本番に 出した" });
  assert.equal(checkDone("").ok, false);
  assert.equal(checkDone("あ".repeat(201)).ok, false);
});

test("titleWords・rankPins：「○○のピン」を題の言葉に", () => {
  assert.deepEqual(titleWords("配信まとめのピン"), ["配信まとめ"]);
  assert.deepEqual(titleWords("配信 まとめ"), ["配信", "まとめ"]);
  assert.deepEqual(titleWords("a*(b),c"), ["a", "b", "c"]);
  const rows = [
    { title: "配信まとめ（下書き）", created_at: "2026-11-22T01:00:00Z" },
    { title: "配信まとめ", created_at: "2026-11-20T01:00:00Z" },
    { title: "古い配信まとめ", created_at: "2026-11-23T01:00:00Z" },
  ];
  assert.deepEqual(rankPins(rows, "配信まとめ").map((r) => r.title), ["配信まとめ", "配信まとめ（下書き）", "古い配信まとめ"]);
});

test("jstSince：日本時間の今日 0 時・今週の月曜 0 時", () => {
  const now = Date.parse("2026-11-22T00:30:00Z"); // 日本時間 11/22（日）9:30
  assert.equal(jstSince("today", now), "2026-11-21T15:00:00.000Z");
  assert.equal(jstSince("week", now), "2026-11-15T15:00:00.000Z"); // 11/16（月）0 時
  const mon = Date.parse("2026-11-15T16:00:00Z"); // 日本時間 11/16（月）1:00
  assert.equal(jstSince("week", mon), "2026-11-15T15:00:00.000Z");
});

/* v1.129.0（5便目） */
import { linkUrl, normWorkState, prLinks, workKey, workName, workOut, workShownState } from "../src/manager-core.ts";

test("workName・workKey：同じ作業の形", () => {
  assert.equal(workName("  マネージャーくん  5便目 "), "マネージャーくん 5便目");
  assert.equal(workName(""), null);
  assert.equal(workKey("マネージャーくん 5便目"), workKey("ﾏﾈｰｼﾞｬｰくん５便目"));
  assert.equal(workKey("るーみん「LP」直し"), workKey("るーみんLP直し"));
  assert.notEqual(workKey("るーみん LP"), workKey("るーみん YouTube"));
});

test("normWorkState・linkUrl", () => {
  assert.equal(normWorkState("完了"), "済み");
  assert.equal(normWorkState("再開"), "進行中");
  assert.equal(normWorkState("あとで"), null);
  assert.deepEqual(linkUrl(""), { ok: true, url: null });
  assert.equal(linkUrl("http://x").ok, false);
  assert.deepEqual(linkUrl("https://github.com/a/b/pull/1"), { ok: true, url: "https://github.com/a/b/pull/1" });
});

test("workShownState・workOut：中に判断待ちがあれば判断待ち", () => {
  const w = { id: 3, name: "作業", area: "開発部", state: "進行中", touched_at: "2026-11-22T00:00:00Z" };
  assert.equal(workShownState(w, [{ state: "進行中" }]), "進行中");
  assert.equal(workShownState(w, [{ state: "進行中" }, { state: "判断待ち" }]), "判断待ち");
  assert.equal(workShownState({ ...w, state: "済み" }, [{ state: "判断待ち" }]), "済み");
  const o = workOut(w, [{ state: "判断待ち", touched_at: "2026-11-22T01:00:00Z" }]);
  assert.equal(o.チャットの数, 1); assert.equal(o.判断待ち, 1); assert.equal(o.最後に触った, "2026-11-22 10:00");
});

test("prLinks：PR の住所だけを 1 つずつ", () => {
  const d = [
    { link: "https://github.com/a/b/pull/2", at: "2026-11-22T01:00:00Z", chat_no: 5 },
    { link: "https://github.com/a/b/pull/2", at: "2026-11-22T00:00:00Z", chat_no: 5 },
    { link: "https://example.com", at: "2026-11-22T00:00:00Z", chat_no: 5 },
    { link: null, at: "2026-11-22T00:00:00Z", chat_no: 5 },
  ];
  assert.equal(prLinks(d).length, 1);
});

/* v1.132.0 */
import { checkCapture as cc2, groupName } from "../src/manager-core.ts";
test("groupName・checkCapture の group", () => {
  assert.equal(groupName("  るーみん  LP "), "るーみん LP");
  assert.equal(groupName(""), null);
  const c = cc2({ url: "https://claude.ai/chat/0123abcd-0000-0000-0000-000000000000", title: "t", turns: [{ user: "a", reply: "b" }], group: "試しの作業" });
  assert.ok(c.ok && c.group === "試しの作業");
});

/* v1.133.0：誰の番・進み具合・タブ */
import { turnLabel, nextTurn, workProgress, checkTabs } from "../src/manager-core.ts";
test("turnLabel：寝かせ中・閉じたは出さない、判断待ちは Naoki の番", () => {
  assert.equal(turnLabel({ state: "進行中", turn: "AI" }), "AI が作業中");
  assert.equal(turnLabel({ state: "進行中", turn: "新着" }), "返事が来た");
  assert.equal(turnLabel({ state: "判断待ち", turn: null }), "Naoki の番");
  assert.equal(turnLabel({ state: "閉じた", turn: "新着" }), null);
  assert.equal(turnLabel({ state: "進行中", turn: null }), null);
});
test("nextTurn：変わっていなければ前のまま、裏で開いただけでは点かない", () => {
  assert.equal(nextTurn("Naoki", false, false), null);
  assert.equal(nextTurn("新着", false, true), "Naoki");
  assert.equal(nextTurn(null, true, false), "新着");
  assert.equal(nextTurn("新着", true, true), "Naoki");
  assert.equal(nextTurn("AI", false, false), "新着");
});
test("workProgress：Naoki の番が先に赤、AI だけなら青、済みは灰", () => {
  const w = { state: "進行中" };
  assert.equal(workProgress(w, [{ state: "進行中", turn: "AI" }], []).色, "blue");
  const p = workProgress(w, [{ state: "進行中", turn: "AI" }], [{ state: "OK待ち" }, { state: "済み" }, { state: "やめた" }]);
  assert.deepEqual([p.色, p.Naokiの番, p.AIが作業中, p.依頼の済み, p.依頼の全部], ["red", 1, 1, 1, 2]);
  assert.equal(workProgress({ state: "済み" }, [], []).色, "grey");
  assert.equal(workProgress(w, [{ state: "進行中", turn: null }], []).色, "green");
});
test("checkTabs：http(s) だけ・同じ住所は 1 つ・40 本まで", () => {
  const t = checkTabs([{ url: "https://github.com/a/b/pull/1", title: "PR" }, { url: "https://github.com/a/b/pull/1" }, { url: "chrome://extensions" }, { url: "javascript:alert(1)" }]);
  assert.deepEqual(t, [{ url: "https://github.com/a/b/pull/1", title: "PR" }]);
  assert.equal(checkTabs(Array.from({ length: 50 }, (_, i) => ({ url: `https://x.jp/${i}` }))).length, 40);
});

/* v1.134.0：「今」のカードのチャットの並び */
import { nowChats } from "../src/manager-core.ts";
test("nowChats：返事が来た → Naoki の番 → AI、閉じたは出さない、3 本まで", () => {
  const cs = [
    { no: 1, name: "a", state: "進行中", turn: "AI", touched_at: "2026-11-22T03:00:00Z" },
    { no: 2, name: "b", state: "進行中", turn: "新着", touched_at: "2026-11-22T01:00:00Z" },
    { no: 3, name: "c", state: "閉じた", turn: "新着", touched_at: "2026-11-22T04:00:00Z" },
    { no: 4, name: "d", state: "判断待ち", turn: null, touched_at: "2026-11-22T02:00:00Z" },
    { no: 5, name: "e", state: "進行中", turn: null, touched_at: "2026-11-22T05:00:00Z" },
  ];
  assert.deepEqual(nowChats(cs).map((c) => c.no), [2, 4, 1]);
});

/* v1.136.0：評価 */
import { checkScore, isPerfect, scoreTrend, needsScore, kindName } from "../src/manager-core.ts";
test("checkScore：0〜100 の整数だけ", () => {
  assert.equal(checkScore({ quality: 100, system: "90" }).ok, true);
  assert.equal(checkScore({ quality: 101, system: 90 }).ok, false);
  assert.equal(checkScore({ quality: "", system: 90 }).ok, false);
  assert.equal(checkScore({ quality: 85.5, system: 90 }).ok, false);
});
test("isPerfect・scoreTrend・needsScore・kindName", () => {
  assert.equal(isPerfect({ quality: 100, system: 100 }), true);
  assert.equal(isPerfect({ quality: 100, system: 90 }), false);
  const t = scoreTrend([{ quality: 100, system: 80 }, { quality: 80, system: 60 }]);
  assert.deepEqual([t.回数, t.クオリティ, t.仕組み, t.前のクオリティ], [2, 90, 70, null]);
  assert.equal(needsScore({ state: "済み", done_at: "2026-11-22T06:00:00Z" }), true);
  assert.equal(needsScore({ state: "済み", done_at: "2026-11-22T06:00:00Z", scored: true }), false);
  assert.equal(needsScore({ state: "済み", done_at: "2026-11-21T06:00:00Z" }), false);
  assert.equal(kindName("  X の  ポスト作成 "), "X の ポスト作成");
});

import { badgeCount } from "../src/manager-core.ts";
test("badgeCount：判断待ちと 24 時間以内の新着だけ数える（見たあとの Naoki の番は数えない）", () => {
  const now = Date.parse("2026-11-27T00:00:00Z");
  const rows = [
    { state: "判断待ち", turn: null, turn_at: null },
    { state: "判断待ち", turn: "Naoki", turn_at: "2026-11-20T00:00:00Z" },
    { state: "進行中", turn: "新着", turn_at: "2026-11-26T12:00:00Z" },
    { state: "進行中", turn: "新着", turn_at: "2026-11-25T00:00:00Z" },
    { state: "進行中", turn: "Naoki", turn_at: "2026-11-26T23:00:00Z" },
    { state: "閉じた", turn: "新着", turn_at: "2026-11-26T23:00:00Z" },
  ];
  assert.equal(badgeCount(rows, now), 3);
});

import { needsYou, workProgress as wp2 } from "../src/manager-core.ts";
test("needsYou と workProgress：要対応は判断待ちと 24 時間以内の新着、見たあとは返事待ち", () => {
  const now = Date.now(), h = 3600e3;
  assert.equal(needsYou({ state: "判断待ち", turn: null }, now), true);
  assert.equal(needsYou({ state: "寝かせ中", turn: "新着", turn_at: new Date(now).toISOString() }, now), false);
  assert.equal(needsYou({ state: "進行中", turn: "新着", turn_at: new Date(now - 2 * h).toISOString() }, now), true);
  assert.equal(needsYou({ state: "進行中", turn: "新着", turn_at: new Date(now - 30 * h).toISOString() }, now), false);
  const p = wp2({ state: "進行中" }, [
    { state: "判断待ち", turn: "Naoki" },
    { state: "進行中", turn: "Naoki" },
    { state: "進行中", turn: "新着", turn_at: new Date(now - h).toISOString() },
  ], []);
  assert.equal(p.要対応, 2); assert.equal(p.返事待ち, 1);
});

// v1.156.0：決めること（判断待ち と 24 時間以内に返事が来たもの・待たせている長い順・48 時間超えは古い）
import { decideRows } from "../src/manager-core.js";
test("decideRows：判断待ちと新しい返事だけを古い順に・48時間超えに印", () => {
  const now = Date.parse("2026-12-02T06:00:00Z");
  const rows = [
    { no: 1, state: "判断待ち", touched_at: "2026-11-26T06:00:00Z", turn: null, turn_at: null },
    { no: 2, state: "進行中", turn: "新着", turn_at: "2026-12-02T05:00:00Z", touched_at: "2026-12-02T05:00:00Z" },
    { no: 3, state: "進行中", turn: "新着", turn_at: "2026-11-30T05:00:00Z" },
    { no: 4, state: "進行中", turn: "Naoki", turn_at: "2026-12-02T05:30:00Z" },
    { no: 5, state: "寝かせ中", turn: "新着", turn_at: "2026-12-02T05:30:00Z" },
    { no: 6, state: "判断待ち", touched_at: "2026-12-02T04:00:00Z" },
  ];
  const out = decideRows(rows as any, now);
  assert.deepEqual(out.map((r) => r.no), [1, 6, 2]);
  assert.equal(out[0].stale, true);
  assert.equal(out[1].stale, false);
});

// v1.157.0：自動で完了にしてよい作業
import { workIdle } from "../src/manager-core.js";
test("workIdle：中のチャットが全部閉じ・タブ無しだけ。受け箱・タブあり・チャット無しは除く", () => {
  const keep = ["受け箱"];
  assert.equal(workIdle({ state: "進行中", name: "A", tabs: null }, ["閉じた", "閉じた"], keep), true);
  assert.equal(workIdle({ state: "進行中", name: "A", tabs: null }, ["閉じた", "寝かせ中"], keep), false);
  assert.equal(workIdle({ state: "進行中", name: "A", tabs: [{ url: "https://x" }] }, ["閉じた"], keep), false);
  assert.equal(workIdle({ state: "進行中", name: "A", tabs: null }, [], keep), false);
  assert.equal(workIdle({ state: "進行中", name: "受け箱", tabs: null }, ["閉じた"], keep), false);
  assert.equal(workIdle({ state: "済み", name: "A", tabs: null }, ["閉じた"], keep), false);
});
