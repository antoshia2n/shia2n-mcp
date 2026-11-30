// 2026-11-30：update_task の notes・sub_ops と add_task の notes を、偽の Firestore で本物の処理に通す
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { handleTaskmasterUpdateTask, handleTaskmasterAddTask, toFVal, fromVal } from "../src/taskmaster.js";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env = { NAOKI_UID: "u1", FIREBASE_SA_EMAIL: "sa@example.com", FIREBASE_SA_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }).toString() } as any;

type Docs = Record<string, Record<string, unknown>>;
function fake(docs: Docs, commitStatus?: string) {
  const calls: { method: string; url: string; body?: any }[] = [];
  const doc = (id: string) => ({
    name: `projects/p/databases/d/documents/users/u1/tm_tasks/${id}`, updateTime: `t-${id}`,
    fields: Object.fromEntries(Object.entries(docs[id]).map(([k, v]) => [k, toFVal(v)])),
  });
  (globalThis as any).fetch = async (input: string, init?: RequestInit) => {
    const url = String(input), method = init?.method ?? "GET";
    const body = init?.body ? (String(init.body).startsWith("{") ? JSON.parse(String(init.body)) : String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "tok" });
    if (url.endsWith("/app_data/tm_layout")) return Response.json({ name: "x", fields: { value: toFVal({ version: 2 }) } });
    if (url.endsWith(":commit")) return commitStatus ? Response.json({ error: { status: commitStatus } }, { status: 400 }) : Response.json({});
    const m = /\/tm_tasks\/([^/?]+)(\?|$)/.exec(url);
    if (m && method === "GET") { const id = decodeURIComponent(m[1]); return docs[id] ? Response.json(doc(id)) : new Response("", { status: 404 }); }
    if (m && method === "PATCH") return Response.json({});
    return new Response("unexpected " + url, { status: 500 });
  };
  return calls;
}
const call = async (h: typeof handleTaskmasterUpdateTask, body: object) => {
  const res = await h(new Request("https://x/taskmaster/tasks/update", { method: "POST", body: JSON.stringify(body) }), env);
  return { status: res.status, data: await res.json() as any };
};
const fieldsOf = (w: any) => Object.fromEntries(Object.entries(w.update.fields).map(([k, v]) => [k, fromVal(v as any)]));

const base = (): Docs => ({
  src: { id: "src", title: "X集客構築フェーズ", notes: "Naoki のメモ", subtasks: [{ id: "a", title: "構成", done: false, est: 60 }, { id: "b", title: "図解", done: true, est: 30, memo: "m" }, { id: "c", title: "通し", done: false }] },
  dst: { id: "dst", title: "X集客構築フェーズ2", subtasks: [{ id: "z", title: "前からある", done: false }] },
});

test("移す・名前を変える・メモに足す：元と先を 1 回の commit で、読んだ時のままの文書にだけ書く", async () => {
  const calls = fake(base());
  const { status, data } = await call(handleTaskmasterUpdateTask, {
    task_id: "src", notes_add: "詳細はここ",
    sub_ops: [{ op: "move", id: "b", to_task: "dst" }, { op: "rename", id: "a", title: "構成を決める" }],
  });
  assert.equal(status, 200, JSON.stringify(data));
  const commits = calls.filter((c) => c.url.endsWith(":commit"));
  assert.equal(commits.length, 1);
  assert.equal(calls.filter((c) => c.method === "PATCH").length, 0);
  const [w1, w2] = commits[0].body.writes;
  assert.equal(commits[0].body.writes.length, 2);
  assert.deepEqual(w1.currentDocument, { updateTime: "t-src" });
  assert.deepEqual(w2.currentDocument, { updateTime: "t-dst" });
  assert.deepEqual(w1.updateMask.fieldPaths.sort(), ["notes", "subtasks"]);
  assert.deepEqual(w2.updateMask.fieldPaths, ["subtasks"]);
  const f1 = fieldsOf(w1), f2 = fieldsOf(w2);
  assert.equal(f1.notes, "Naoki のメモ\n詳細はここ");
  assert.deepEqual((f1.subtasks as any[]).map((s) => s.title), ["構成を決める", "通し"]);
  assert.deepEqual(f2.subtasks, [{ id: "z", title: "前からある", done: false }, { id: "b", title: "図解", done: true, est: 30, memo: "m" }]);
  assert.equal(data.notes, "Naoki のメモ\n詳細はここ");
  assert.deepEqual(data.subtasks.map((s: any) => s.id), ["a", "c"]);
  assert.deepEqual(data.moved_to.subtasks.map((s: any) => s.id), ["z", "b"]);
  assert.equal(data.moved_to.task.id, "dst");
});

test("消す：先が無いときは 1 本だけ commit", async () => {
  const calls = fake(base());
  const { status, data } = await call(handleTaskmasterUpdateTask, { task_id: "src", sub_ops: [{ op: "remove", id: "c" }] });
  assert.equal(status, 200);
  const c = calls.filter((x) => x.url.endsWith(":commit"));
  assert.equal(c[0].body.writes.length, 1);
  assert.deepEqual(data.subtasks.map((s: any) => s.id), ["a", "b"]);
  assert.equal(data.moved_to, undefined);
});

test("画面で同時に直されていたら 409 で返す", async () => {
  fake(base(), "FAILED_PRECONDITION");
  const { status, data } = await call(handleTaskmasterUpdateTask, { task_id: "src", sub_ops: [{ op: "remove", id: "c" }] });
  assert.equal(status, 409);
  assert.equal(data.error, "conflict");
});

test("移す先が無い・id が見つからないときは何も書かない", async () => {
  let calls = fake(base());
  let r = await call(handleTaskmasterUpdateTask, { task_id: "src", sub_ops: [{ op: "move", id: "b", to_task: "nope" }] });
  assert.equal(r.status, 404);
  assert.equal(calls.filter((c) => c.method !== "GET" && !c.url.includes("oauth2")).length, 0);
  calls = fake(base());
  r = await call(handleTaskmasterUpdateTask, { task_id: "src", sub_ops: [{ op: "remove", id: "zz" }] });
  assert.equal(r.status, 400);
  assert.deepEqual(r.data.subtasks.map((s: any) => s.id), ["a", "b", "c"]);
  assert.equal(calls.filter((c) => c.method !== "GET" && !c.url.includes("oauth2")).length, 0);
});

test("notes は置き換え・notes と notes_add の同時は止める・sub_ops が無ければ今までどおり PATCH", async () => {
  let calls = fake(base());
  let r = await call(handleTaskmasterUpdateTask, { task_id: "src", notes: "新しいメモ" });
  assert.equal(r.status, 200);
  const p = calls.find((c) => c.method === "PATCH")!;
  assert.ok(p.url.includes("updateMask.fieldPaths=notes"));
  assert.equal(fromVal(p.body.fields.notes), "新しいメモ");
  calls = fake(base());
  r = await call(handleTaskmasterUpdateTask, { task_id: "src", notes: "a", notes_add: "b" });
  assert.equal(r.status, 400);
  assert.equal(calls.length, 0);
});

test("見積もりは sub_ops のあとの並びに当たる（足したものに名前で入れられる）", async () => {
  const calls = fake(base());
  const r = await call(handleTaskmasterUpdateTask, { task_id: "src", sub_ops: [{ op: "add", title: "見直し" }], subtask_est: [{ subtask: "見直し", minutes: 15 }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const subs = fieldsOf(calls.find((c) => c.url.endsWith(":commit"))!.body.writes[0]).subtasks as any[];
  assert.equal(subs[3].title, "見直し");
  assert.equal(subs[3].est, 15);
});

test("add_task：notes をメモの欄に入れて返す", async () => {
  const calls = fake(base());
  const res = await handleTaskmasterAddTask(new Request("https://x/taskmaster/tasks", { method: "POST", body: JSON.stringify({ title: "X集客構築フェーズ2", notes: " 詳しいこと " }) }), env);
  const data = await res.json() as any;
  assert.equal(res.status, 201);
  assert.equal(data.notes, "詳しいこと");
  const p = calls.find((c) => c.method === "PATCH")!;
  assert.equal(fromVal(p.body.fields.notes), "詳しいこと");
});
