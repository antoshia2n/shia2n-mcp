/**
 * TaskMaster のテンプレを Claude から作る・上書きする（2026-12-04 開発部・台帳 #205）
 *
 * 置き場：users/{uid}/app_data/templates の value（行の配列 1 本・画面の src/lib/templates.js の makeTemplate と同じ形）
 *
 * 画面を壊さないための決め：
 * - 画面は行ごとの差分を、最新を読み直す transaction で混ぜて保存し（taskmaster の src/sync/firestore.js saveRows）、
 *   onSnapshot で見張っている。外から 1 行足す・直すと、画面はそれを読み込み、画面の保存でも消えない。
 * - こちらは読んだ時のままの文書（updateTime）にだけ書く。画面が同じ瞬間に保存していたら書かずに読み直す（2 回まで）。
 * - 触らない行は、読んだ Firestore の値をそのまま書き戻す（型の変換で日付や小数が変わらないように）。
 * - 消す道具は作らない（消すのは画面で）。
 */
import type { Env } from "./index.js";
import { FIRESTORE_BASE, getFirestoreToken, fsGetOrNull, fromVal, toFVal, expandValue, templateSummary, type FSDoc, type FVal } from "./taskmaster.js";
import { subEstOf } from "./taskmaster-subs.js";

type Item = Record<string, unknown>;

export const TPL_TITLE_MAX = 80;
const PRIORITIES = ["high", "medium", "low"];
const SAKI_GROUP_ID = "saki_grp"; // アイデア（先延ばし）の置き場。テンプレの時間帯には入れない（画面の templateFromTask と同じ）

export type SaveTemplateInput = {
  id?: string;
  title?: string;
  keywords?: string;
  howto?: string;
  subtasks?: { title: string; minutes?: number }[];
  priority?: string;
  groupId?: string | null;
  projectId?: string | null;
};

export type SaveCtx = {
  groups: { id: string; title: string }[] | null; // null＝groups の文書が無い
  projectIds: Set<string>;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const newId = () => Math.random().toString(36).slice(2, 9); // 画面の newId と同じ形
const subTitleOf = (s: unknown): string => {
  if (typeof s === "string") return s;
  if (s && typeof s === "object") { const o = s as Item; return str(o.title) || str(o.text) || str(o.name); }
  return "";
};

export type Plan =
  | { ok: true; created: boolean; row: Item; index: number; changed: Item }
  | { ok: false; error: string; [k: string]: unknown };

/** 読んだ行の並びと入力から、書く 1 行を決める（書かない）。index は置き換える位置（新規は -1） */
export function planTemplateSave(rows: Item[], body: SaveTemplateInput, ctx: SaveCtx, makeId: () => string = newId): Plan {
  const has = (k: keyof SaveTemplateInput) => body[k] !== undefined;
  // 題名
  let title: string | undefined;
  if (has("title")) {
    title = str(body.title).trim();
    if (!title) return { ok: false, error: "title is empty", note: "何も書いていません" };
    if ([...title].length > TPL_TITLE_MAX) return { ok: false, error: "title too long", 字数: [...title].length, 上限: TPL_TITLE_MAX, note: "何も書いていません" };
  }
  // 重要度
  if (has("priority") && !PRIORITIES.includes(str(body.priority))) return { ok: false, error: "priority は high・medium・low のどれか", note: "何も書いていません" };
  // 時間帯
  if (has("groupId") && body.groupId !== null && body.groupId !== "") {
    const g = str(body.groupId);
    const choices = (ctx.groups ?? []).filter((x) => x.id !== SAKI_GROUP_ID);
    if (!choices.some((x) => x.id === g)) return { ok: false, error: "group not found", 候補: choices, note: "何も書いていません。時間帯は 候補 の id を渡してください" };
  }
  // プロジェクト
  if (has("projectId") && body.projectId !== null && body.projectId !== "") {
    if (!ctx.projectIds.has(str(body.projectId))) return { ok: false, error: "project not found", note: "何も書いていません。taskmaster__list_tasks の projects の id を渡してください" };
  }
  // チェック
  if (has("subtasks")) {
    if (!Array.isArray(body.subtasks) || body.subtasks.length > 50) return { ok: false, error: "subtasks は 50 件までの配列", note: "何も書いていません" };
    if (body.subtasks.some((s) => !s || !str(s.title).trim())) return { ok: false, error: "subtasks に名前の無いものがあります", note: "何も書いていません" };
  }

  const live = rows.filter((r) => r && typeof r.id === "string" && !r.archived);
  const subsFrom = (prev: unknown[]) => {
    const prevByTitle = new Map(prev.map((s) => [subTitleOf(s).trim(), s && typeof s === "object" ? str((s as Item).id) : ""]));
    const used = new Set<string>();
    return (body.subtasks ?? []).map((s) => {
      const t = str(s.title).trim();
      const keep = prevByTitle.get(t);
      const id = keep && !used.has(keep) ? keep : makeId(); // 同じ名前のチェックは id を残す
      used.add(id);
      const est = subEstOf(s.minutes);
      return { id, title: t, done: false, ...(est ? { est } : {}) };
    });
  };
  const fields = (prevSubs: unknown[]): Item => {
    const f: Item = {};
    if (title !== undefined) f.title = title;
    if (has("keywords")) f.keywords = str(body.keywords).trim();
    if (has("howto")) f.howto = str(body.howto);
    if (has("subtasks")) f.subtasks = subsFrom(prevSubs);
    if (has("priority")) f.priority = str(body.priority);
    if (has("groupId")) f.groupId = body.groupId ? str(body.groupId) : null;
    if (has("projectId")) f.projectId = body.projectId ? str(body.projectId) : null;
    return f;
  };

  // 上書き
  if (body.id !== undefined && body.id !== "") {
    const index = rows.findIndex((r) => r && r.id === body.id && !r.archived);
    if (index < 0) return { ok: false, error: "template not found", note: "何も書いていません。taskmaster__list_templates の id を渡してください" };
    if (title !== undefined && live.some((r) => r.id !== body.id && str(r.title).trim() === title)) {
      const other = live.find((r) => r.id !== body.id && str(r.title).trim() === title)!;
      return { ok: false, error: "same title exists", id: other.id, note: "何も書いていません。同じ名前のテンプレが別にあります" };
    }
    const prev = rows[index];
    const f = fields(Array.isArray(prev.subtasks) ? prev.subtasks : []);
    if (!Object.keys(f).length) return { ok: false, error: "nothing to change", note: "何も書いていません。直す欄を 1 つ以上渡してください" };
    return { ok: true, created: false, index, row: { ...prev, ...f, id: prev.id }, changed: f };
  }

  // 新規
  if (title === undefined) return { ok: false, error: "title is required", note: "何も書いていません。新しく作るときは title が要ります" };
  const same = live.find((r) => str(r.title).trim() === title);
  if (same) return { ok: false, error: "same title exists", id: same.id, note: "何も書いていません。直すならこの id を渡して上書きしてください" };
  const ids = new Set(rows.map((r) => r && r.id));
  let id = makeId();
  for (let i = 0; ids.has(id) && i < 20; i++) id = makeId();
  if (ids.has(id)) return { ok: false, error: "id を作れませんでした", note: "何も書いていません" };
  const order = rows.reduce((m, r) => Math.max(m, typeof r.order === "number" && Number.isFinite(r.order) ? r.order + 1 : 0), rows.length);
  // 画面の makeTemplate と同じ欄をそろえる
  const row: Item = {
    id, title: "新しいテンプレ", keywords: "", howto: "", subtasks: [], priority: "medium",
    groupId: null, projectId: null, links: [], when: "", why: "", who: "", whom: "", criteria: "", order,
    ...fields([]),
  };
  return { ok: true, created: true, index: -1, row, changed: row };
}

// ─────────────────────────────────────────────
// Firestore へ書く
// ─────────────────────────────────────────────

/** 文書の value をそのままの Firestore の値の並びで取り出す（触らない行を変えずに書き戻すため） */
export function rawRows(doc: FSDoc | null): FVal[] {
  const v = doc?.fields?.value as FVal | undefined;
  if (!v) return [];
  if (!("arrayValue" in v)) throw new Error("templates の value が配列ではありません（画面の形と違うため書きません）");
  return ((v.arrayValue as { values?: FVal[] }).values ?? []);
}

/** 上書きは、直す欄だけを入れ替える（ほかの欄は読んだ Firestore の値のまま） */
export function mergeRaw(v: FVal, changed: Item): FVal {
  const fields = { ...(((v.mapValue as { fields?: Record<string, FVal> } | undefined)?.fields) ?? {}) };
  for (const [k, val] of Object.entries(changed)) fields[k] = toFVal(val);
  return { mapValue: { fields } };
}

async function commitTemplates(token: string, path: string, doc: FSDoc | null, values: FVal[]): Promise<"ok" | "conflict"> {
  const name = doc?.name ?? `${FIRESTORE_BASE.replace(/^https:\/\/firestore\.googleapis\.com\/v1\//, "")}/${path}`;
  const body = {
    writes: [{
      update: { name, fields: { value: { arrayValue: { values } } } },
      updateMask: { fieldPaths: ["value"] },
      currentDocument: doc?.updateTime ? { updateTime: doc.updateTime } : { exists: false },
    }],
  };
  const res = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.ok) return "ok";
  const err = await res.json().catch(() => ({})) as { error?: { status?: string; message?: string } };
  if (["FAILED_PRECONDITION", "ABORTED", "NOT_FOUND", "ALREADY_EXISTS"].includes(err.error?.status ?? "")) return "conflict";
  throw new Error(`Firestore commit failed: ${res.status} ${err.error?.status ?? ""} ${err.error?.message ?? ""}`);
}

async function readCtx(token: string, uid: string): Promise<SaveCtx> {
  const [g, p] = await Promise.all([
    fsGetOrNull(token, `users/${uid}/app_data/groups`),
    fsGetOrNull(token, `users/${uid}/app_data/projects`),
  ]);
  const groups = g ? expandValue(g).filter((x) => typeof x.id === "string").map((x) => ({ id: String(x.id), title: str(x.title) })) : null;
  const projectIds = new Set((p ? expandValue(p) : []).filter((x) => typeof x.id === "string" && !x.archived).map((x) => String(x.id)));
  return { groups, projectIds };
}

export async function handleTaskmasterSaveTemplate(body: SaveTemplateInput, env: Env): Promise<Item> {
  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) return { error: "env not configured" };
  const token = await getFirestoreToken(env);
  const path = `users/${uid}/app_data/templates`;
  const needCtx = (body.groupId !== undefined && body.groupId !== null && body.groupId !== "") || (body.projectId !== undefined && body.projectId !== null && body.projectId !== "");
  const ctx: SaveCtx = needCtx ? await readCtx(token, uid) : { groups: [], projectIds: new Set() };

  for (let attempt = 0; attempt < 3; attempt++) {
    const doc = await fsGetOrNull(token, path);
    const raws = rawRows(doc);
    const rows = raws.map((v) => fromVal(v) as Item);
    // 画面の assertRows と同じ確かめ：id が無い・重なる行があれば書かない（画面の同期が止まるため）
    const seen = new Set<unknown>();
    for (const r of rows) {
      if (!r || typeof r !== "object" || r.id == null || seen.has(r.id)) return { error: "templates に id の無い行か重なる行があります", note: "何も書いていません。開発部へ" };
      seen.add(r.id);
    }
    const plan = planTemplateSave(rows, body, ctx);
    if (!plan.ok) return plan;
    const values = plan.index < 0 ? [...raws, toFVal(plan.row)] : raws.map((v, i) => (i === plan.index ? mergeRaw(v, plan.changed) : v));
    const r = await commitTemplates(token, path, doc, values);
    if (r === "ok") return { ok: true, created: plan.created, template: templateSummary(plan.row) };
  }
  return { error: "conflict", note: "画面で同時に保存されていて、3 回とも書けませんでした。何も書いていません。少しおいて呼び直してください" };
}
