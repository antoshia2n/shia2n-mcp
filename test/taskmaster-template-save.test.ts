// 2026-12-04（台帳 #205）：taskmaster__save_template を、偽の Firestore で本物の処理に通す
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { planTemplateSave, handleTaskmasterSaveTemplate } from "../src/taskmaster-template-save.js";
import { toFVal, fromVal, readTemplates, templateSummary, withTemplate, buildNewTask } from "../src/taskmaster.js";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env = { NAOKI_UID: "u1", FIREBASE_SA_EMAIL: "sa@example.com", FIREBASE_SA_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }).toString() } as any;

const mail = { id: "l04chn7", title: "郵便対応", keywords: "", howto: "", subtasks: [], priority: "medium", groupId: "morning", projectId: "p1", links: [{ url: "https://x.jp", label: "x" }], order: 0, when: "朝" };
const ctx = { groups: [{ id: "morning", title: "朝" }, { id: "saki_grp", title: "先延ばし" }], projectIds: new Set(["p1"]) };

test("新しく作る：画面の makeTemplate と同じ欄がそろい、チェックはまっさら・見積もりは est", () => {
  const p = planTemplateSave([mail], { title: " 出張・旅行・帰省の持ち物 ", subtasks: [{ title: "充電器", minutes: 1 }, { title: "着替え" }] }, ctx, (() => { let n = 0; return () => "id" + n++; })());
  assert.equal(p.ok, true);
  if (!p.ok) return;
  assert.equal(p.created, true);
  const r = p.row as any;
  assert.equal(r.title, "出張・旅行・帰省の持ち物");
  assert.deepEqual(r.subtasks, [{ id: "id1", title: "充電器", done: false, est: 1 }, { id: "id2", title: "着替え", done: false }]);
  assert.equal(r.priority, "medium");
  assert.equal(r.groupId, null);
  assert.deepEqual(r.links, []);
  for (const k of ["keywords", "howto", "when", "why", "who", "whom", "criteria"]) assert.equal(r[k], "", k);
  assert.equal(r.order, 1);
});

test("新しく作る：同じ名前・題名なし・長すぎ・無い時間帯やプロジェクトは書かない", () => {
  assert.deepEqual((planTemplateSave([mail], { title: "郵便対応" }, ctx) as any).id, "l04chn7");
  assert.equal((planTemplateSave([mail], { keywords: "a" }, ctx) as any).error, "title is required");
  assert.equal((planTemplateSave([mail], { title: "あ".repeat(81) }, ctx) as any).error, "title too long");
  const g = planTemplateSave([mail], { title: "x", groupId: "night" }, ctx) as any;
  assert.equal(g.error, "group not found");
  assert.deepEqual(g.候補, [{ id: "morning", title: "朝" }]); // 先延ばしは出さない
  assert.equal((planTemplateSave([mail], { title: "x", groupId: "saki_grp" }, ctx) as any).error, "group not found");
  assert.equal((planTemplateSave([mail], { title: "x", projectId: "nope" }, ctx) as any).error, "project not found");
  assert.equal((planTemplateSave([mail], { title: "x", subtasks: [{ title: " " }] }, ctx) as any).error, "subtasks に名前の無いものがあります");
});

test("上書き：渡した欄だけ変わり、リンクや 5W1H は残る・同じ名前のチェックは id を残す", () => {
  const prev = { ...mail, subtasks: [{ id: "s1", title: "開ける", done: false }] };
  const p = planTemplateSave([prev], { id: "l04chn7", howto: "開けて仕分ける", subtasks: [{ title: "開ける", minutes: 5 }, { title: "捨てる" }], projectId: null }, ctx, () => "new");
  assert.equal(p.ok, true);
  if (!p.ok) return;
  assert.equal(p.created, false);
  const r = p.row as any;
  assert.equal(r.title, "郵便対応");
  assert.equal(r.howto, "開けて仕分ける");
  assert.deepEqual(r.subtasks, [{ id: "s1", title: "開ける", done: false, est: 5 }, { id: "new", title: "捨てる", done: false }]);
  assert.equal(r.projectId, null);
  assert.equal(r.groupId, "morning");
  assert.deepEqual(r.links, mail.links);
  assert.equal(r.when, "朝");
  assert.deepEqual(Object.keys(p.changed).sort(), ["howto", "projectId", "subtasks"]);
});

test("上書き：無い id・しまった id・何も渡さない・別のテンプレと同じ名前は書かない", () => {
  assert.equal((planTemplateSave([mail], { id: "zzz", title: "a" }, ctx) as any).error, "template not found");
  assert.equal((planTemplateSave([{ ...mail, archived: true }], { id: "l04chn7", title: "a" }, ctx) as any).error, "template not found");
  assert.equal((planTemplateSave([mail], { id: "l04chn7" }, ctx) as any).error, "nothing to change");
  assert.equal((planTemplateSave([mail, { id: "b", title: "別" }], { id: "l04chn7", title: "別" }, ctx) as any).error, "same title exists");
});

// ── 偽の Firestore ──
function fake(initial: Record<string, unknown>[] | null, conflicts = 0) {
  let raw = initial ? { name: "projects/p/databases/d/documents/users/u1/app_data/templates", updateTime: "t0", fields: { value: toFVal(initial), other: { stringValue: "keep" } } } : null;
  let n = 0;
  const commits: any[] = [];
  (globalThis as any).fetch = async (input: string, init?: RequestInit) => {
    const url = String(input), method = init?.method ?? "GET";
    if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "tok" });
    if (url.endsWith("/app_data/groups")) return Response.json({ name: "g", fields: { value: toFVal([{ id: "morning", title: "朝" }]) } });
    if (url.endsWith("/app_data/projects")) return Response.json({ name: "p", fields: { value: toFVal([{ id: "p1", title: "P" }]) } });
    if (url.endsWith("/app_data/templates") && method === "GET") return raw ? Response.json(raw) : new Response("", { status: 404 });
    if (url.endsWith(":commit")) {
      const body = JSON.parse(String(init!.body));
      commits.push(body);
      if (n++ < conflicts) { raw = raw && { ...raw, updateTime: "t" + n }; return Response.json({ error: { status: "FAILED_PRECONDITION" } }, { status: 400 }); }
      const w = body.writes[0];
      raw = { name: w.update.name, updateTime: "t9", fields: { ...(raw?.fields ?? {}), ...w.update.fields } };
      return Response.json({});
    }
    return new Response("unexpected " + url, { status: 500 });
  };
  return { commits, doc: () => raw };
}

test("作る → 一覧に出る → add_task の template_id でチェックが並ぶ（画面のテンプレで足すと同じ中身）", async () => {
  const f = fake([mail]);
  const res = await handleTaskmasterSaveTemplate({ title: "出張・旅行・帰省の持ち物", keywords: "出張 旅行 帰省", subtasks: [{ title: "充電器" }, { title: "着替え", minutes: 10 }], priority: "high", groupId: "morning" }, env) as any;
  assert.equal(res.ok, true);
  assert.equal(res.created, true);
  assert.deepEqual(res.template.subtasks, ["充電器", "着替え"]);
  assert.deepEqual(Object.keys(res.template).sort(), ["groupId", "howto", "id", "keywords", "priority", "projectId", "subtasks", "title"]);
  // 書いた形：value だけ・読んだ時のままの文書にだけ・ほかの欄は残る
  const w = f.commits[0].writes[0];
  assert.deepEqual(w.updateMask.fieldPaths, ["value"]);
  assert.deepEqual(w.currentDocument, { updateTime: "t0" });
  assert.equal(f.doc()!.fields.other.stringValue, "keep");
  // 一覧に出る
  const list = await readTemplates("tok", "u1");
  assert.equal(list.length, 2);
  const made = list.find((t) => t.title === "出張・旅行・帰省の持ち物")!;
  assert.deepEqual(templateSummary(made), res.template);
  // 前の行はそのまま
  assert.deepEqual(list.find((t) => t.id === "l04chn7"), mail);
  // タスクに当てる
  const body = { title: "帰省の準備" };
  const t = withTemplate(buildNewTask(body), made, body) as any;
  assert.deepEqual(t.subtasks.map((s: any) => [s.title, s.done, s.est]), [["充電器", false, undefined], ["着替え", false, 10]]);
  assert.equal(t.priority, "high");
});

test("同じ id で上書き → 一覧にも反映・行の数は変わらない", async () => {
  fake([mail]);
  const res = await handleTaskmasterSaveTemplate({ id: "l04chn7", subtasks: [{ title: "開ける" }], howto: "開けて仕分ける" }, env) as any;
  assert.equal(res.ok, true);
  assert.equal(res.created, false);
  const list = await readTemplates("tok", "u1");
  assert.equal(list.length, 1);
  assert.equal(list[0].howto, "開けて仕分ける");
  assert.deepEqual(list[0].links, mail.links);
  assert.equal(list[0].when, "朝");
});

test("画面が同時に保存していたら読み直して書く・3 回とも当たれば書かない", async () => {
  const a = fake([mail], 1);
  assert.equal(((await handleTaskmasterSaveTemplate({ title: "x" }, env)) as any).ok, true);
  assert.equal(a.commits.length, 2);
  assert.deepEqual(a.commits[1].writes[0].currentDocument, { updateTime: "t1" });
  const b = fake([mail], 9);
  assert.equal(((await handleTaskmasterSaveTemplate({ title: "x" }, env)) as any).error, "conflict");
  assert.equal(b.commits.length, 3);
});

test("文書がまだ無いときは「無いこと」を条件に作る・id の重なる行があれば書かない", async () => {
  const a = fake(null);
  assert.equal(((await handleTaskmasterSaveTemplate({ title: "x" }, env)) as any).ok, true);
  assert.deepEqual(a.commits[0].writes[0].currentDocument, { exists: false });
  assert.equal(a.commits[0].writes[0].update.name, "projects/gen-lang-client-0371348401/databases/ai-studio-622b9a97-52df-425a-85c6-1a2670c54e0a/documents/users/u1/app_data/templates");
  const b = fake([mail, { ...mail }]);
  assert.match(((await handleTaskmasterSaveTemplate({ title: "x" }, env)) as any).error, /重なる行/);
  assert.equal(b.commits.length, 0);
});

test("上書きでは、触らない欄の Firestore の値（小数など）をそのまま残す", async () => {
  const f = fake([{ ...mail, order: 1.5 }]);
  await handleTaskmasterSaveTemplate({ id: "l04chn7", keywords: "郵便" }, env);
  const row = f.commits[0].writes[0].update.fields.value.arrayValue.values[0].mapValue.fields;
  assert.deepEqual(row.order, { doubleValue: 1.5 });
  assert.equal(fromVal(row.keywords), "郵便");
});
