/**
 * TaskMaster Firestore 読み取り／書き込みエンドポイント
 * GET  /taskmaster/tasks       — 未完了タスク・プロジェクト一覧（Bearer 認証必須）
 * POST /taskmaster/tasks       — タスク新規追加（Bearer 認証必須）
 * POST /taskmaster/tasks/update — タスク更新（Bearer 認証必須）
 * GET  /taskmaster/diag        — 診断（Bearer 認証必須）
 *
 * データ構造（診断で確認済み）：
 *   users/{uid}/app_data/tasks    → fields.value が arrayValue（562件）
 *   users/{uid}/app_data/projects → fields.value が arrayValue
 *   各タスクオブジェクトに id / archived / completed / title / status / priority 等が入る
 */

import { Env } from "./index.js";
import { subStats, subView, applySubEst, newSubs, subEstOf, applySubOps, appendSubs, appendNotes, notesHead, type SubStats, type EstInput, type SubOp } from "./taskmaster-subs.js";

const FIREBASE_PROJECT_ID = "gen-lang-client-0371348401";
const FIREBASE_DB_ID = "ai-studio-622b9a97-52df-425a-85c6-1a2670c54e0a";
export const FIRESTORE_BASE =
  `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}` +
  `/databases/${FIREBASE_DB_ID}/documents`;
const TOKEN_URL = "https://oauth2.googleapis.com/token";

// ─────────────────────────────────────────────
// Firebase 認証
// ─────────────────────────────────────────────

export async function getFirestoreToken(env: Env): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  const b64url = (obj: object): string =>
    btoa(JSON.stringify(obj))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

  const signingInput =
    `${b64url({ alg: "RS256", typ: "JWT" })}.${b64url({
      iss: env.FIREBASE_SA_EMAIL,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })}`;

  const pem = env.FIREBASE_SA_PRIVATE_KEY.replace(/\\n/g, "\n");
  const pemBody = pem
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const sigBuf = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body:
      "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer" +
      `&assertion=${signingInput}.${sigB64}`,
  });

  if (!tokenRes.ok) {
    throw new Error(`Token fetch failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  return ((await tokenRes.json()) as { access_token: string }).access_token;
}

// ─────────────────────────────────────────────
// Firestore 型変換（読み取り）
// ─────────────────────────────────────────────

export type FVal = Record<string, unknown>;

export function fromVal(val: FVal): unknown {
  if ("stringValue"    in val) return val.stringValue;
  if ("booleanValue"   in val) return val.booleanValue;
  if ("integerValue"   in val) return Number(val.integerValue);
  if ("doubleValue"    in val) return val.doubleValue;
  if ("nullValue"      in val) return null;
  if ("timestampValue" in val) return (val.timestampValue as string).slice(0, 10);
  if ("mapValue" in val) {
    const fields = (val.mapValue as { fields?: Record<string, FVal> }).fields ?? {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) out[k] = fromVal(v);
    return out;
  }
  if ("arrayValue" in val) {
    const values = (val.arrayValue as { values?: FVal[] }).values ?? [];
    return values.map(fromVal);
  }
  return null;
}

// ─────────────────────────────────────────────
// Firestore 型変換（書き込み）
// ─────────────────────────────────────────────

export function toFVal(v: unknown): FVal {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") {
    if (Number.isInteger(v)) return { integerValue: String(v) };
    return { doubleValue: v };
  }
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) {
    return { arrayValue: { values: v.map(toFVal) } };
  }
  if (typeof v === "object") {
    const fields: Record<string, FVal> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      fields[k] = toFVal(val);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

// ─────────────────────────────────────────────
// Firestore ドキュメント取得
// ─────────────────────────────────────────────

export type FSDoc = { name: string; fields?: Record<string, FVal>; updateTime?: string };

export async function fsGet(token: string, path: string): Promise<FSDoc> {
  const res = await fetch(`${FIRESTORE_BASE}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Firestore GET ${path} failed: ${res.status}`);
  return res.json() as Promise<FSDoc>;
}

// ─────────────────────────────────────────────
// Firestore ドキュメント更新（PATCH + updateMask）
// ─────────────────────────────────────────────

export async function fsPatch(
  token: string,
  path: string,
  fields: Record<string, FVal>,
  updateMask: string[]
): Promise<FSDoc> {
  const maskQuery = updateMask
    .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
    .join("&");
  const res = await fetch(`${FIRESTORE_BASE}/${path}?${maskQuery}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) {
    throw new Error(`Firestore PATCH ${path} failed: ${res.status} ${await res.text()}`);
  }
  return res.json() as Promise<FSDoc>;
}

// ─────────────────────────────────────────────
// タスクの置き場の形（2026-10-02 開発部）
//   version 2：タスクは users/{uid}/tm_tasks/{id} に 1 本ずつ。目印は app_data/tm_layout の value.version
//   それより前：users/{uid}/app_data/tasks の value（配列 1 本）
//   移している途中（value.migrating）は書き込みを断る（移した後の写しから漏れないようにするため）
// ─────────────────────────────────────────────

export type Layout = "v1" | "v2" | "migrating";

export async function fsGetOrNull(token: string, path: string): Promise<FSDoc | null> {
  const res = await fetch(`${FIRESTORE_BASE}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore GET ${path} failed: ${res.status}`);
  return res.json() as Promise<FSDoc>;
}

export async function readLayout(token: string, uid: string): Promise<Layout> {
  const doc = await fsGetOrNull(token, `users/${uid}/app_data/tm_layout`);
  const v = doc?.fields?.value ? (fromVal(doc.fields.value as FVal) as Record<string, unknown> | null) : null;
  if (v && v.version === 2) return "v2";
  if (v && v.migrating === true) return "migrating";
  return "v1";
}

const MIGRATING = { error: "TaskMaster の置き場を移している途中です。1 分ほどおいてもう一度呼んでください", code: "migrating" };

function docToItem(d: FSDoc): Item {
  const out: Item = {};
  for (const [k, v] of Object.entries(d.fields ?? {})) out[k] = fromVal(v);
  if (!out.id) out.id = d.name.split("/").pop();
  return out;
}

// 1 本ずつの置き場を条件で引く（equality 1 つだけ）
/** v1.92.0：リマインドの見回りで使う（欄の値が同じタスクだけを読む・全部は読まない） */
export async function queryTasks(token: string, uid: string, field: string, value: FVal): Promise<Item[]> {
  const res = await fetch(`${FIRESTORE_BASE}/users/${uid}:runQuery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "tm_tasks" }],
        where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value } },
      },
    }),
  });
  if (!res.ok) throw new Error(`Firestore runQuery tm_tasks failed: ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as { document?: FSDoc }[];
  return rows.filter((r) => r.document).map((r) => docToItem(r.document as FSDoc));
}

// 1 本の文書の指定した欄だけを書く（無ければ作る）
async function patchTask(token: string, uid: string, id: string, fields: Item): Promise<void> {
  const f: Record<string, FVal> = {};
  for (const [k, v] of Object.entries(fields)) f[k] = toFVal(v);
  await fsPatch(token, `users/${uid}/tm_tasks/${encodeURIComponent(id)}`, f, Object.keys(fields));
}

// 2026-11-30：読んだ時のままの文書にだけ、まとめて 1 回で書く（全部入るか、何も入らないか）。
// サブタスクを別のタスクへ移すとき、元と先が片方だけ書かれて二重になる・消えるのを防ぐ。
// 読んだあとに画面で直されていたら "conflict"（何も書いていない）
async function commitTaskDocs(token: string, writes: { doc: FSDoc; fields: Item }[]): Promise<"ok" | "conflict"> {
  const body = {
    writes: writes.map(({ doc, fields }) => ({
      update: { name: doc.name, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, toFVal(v)])) },
      updateMask: { fieldPaths: Object.keys(fields) },
      currentDocument: doc.updateTime ? { updateTime: doc.updateTime } : { exists: true },
    })),
  };
  const res = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.ok) return "ok";
  const err = await res.json().catch(() => ({})) as { error?: { status?: string; message?: string } };
  if (["FAILED_PRECONDITION", "ABORTED", "NOT_FOUND"].includes(err.error?.status ?? "")) return "conflict";
  throw new Error(`Firestore commit failed: ${res.status} ${err.error?.status ?? ""} ${err.error?.message ?? ""}`);
}

// v1.15.0：日本時間のいまの時刻（終わった時刻 completedAt に使う）
export function tokyoNowIso(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 19) + "+09:00";
}

// 日本時間の今日（終わった日 doneAt に使う）
function tokyoToday(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

// ─────────────────────────────────────────────
// value フィールドを Item[] に展開
//
// 確認済み構造：
//   fields.value = arrayValue → 各要素が 1 タスクのマップ
//   各タスクは id / title / status / priority / deadline / archived / completed 等を持つ
// ─────────────────────────────────────────────

type Item = Record<string, unknown>;

export function expandValue(doc: FSDoc): Item[] {
  const fields = doc.fields ?? {};

  if (!("value" in fields)) {
    // value フィールドがない場合：フィールドキーを ID として扱う旧パターン
    return Object.entries(fields).map(([id, val]) => {
      const v = fromVal(val);
      return typeof v === "object" && v !== null ? { id, ...(v as Item) } : { id };
    });
  }

  const expanded = fromVal(fields.value as FVal);

  if (Array.isArray(expanded)) {
    // arrayValue：各要素が 1 タスク（id フィールドを内包）
    return (expanded as unknown[]).filter(
      (v): v is Item => typeof v === "object" && v !== null
    ) as Item[];
  }

  if (typeof expanded === "object" && expanded !== null) {
    // mapValue：キーが ID、値がタスクデータ
    return Object.entries(expanded as Record<string, unknown>).map(([id, v]) => ({
      id,
      ...(typeof v === "object" && v !== null ? (v as Item) : {}),
    }));
  }

  return [];
}

// ─────────────────────────────────────────────
// 型定義・変換ヘルパー
// ─────────────────────────────────────────────

type TaskRecord = {
  id: string;
  title: string;
  status: string;
  priority: string;
  deadline: string | null;
  groupId: string | null;
  projectId: string | null;
  repeat?: string;
  templateId?: string;
  /** サブタスクの数・進捗率・見積もり（分）。サブタスクがあるときだけ（v1.81.0） */
  sub?: SubStats;
  /** 先延ばしした回数と、直近 10 回の履歴（2026-11-23・ある時だけ） */
  postponed?: number;
  postpones?: { at: string; from: string; to: string; why?: string }[];
};

type ProjectRecord = {
  id: string;
  title: string;
  status: string;
  endDate: string | null;
};

function str(v: unknown, def = ""): string {
  return typeof v === "string" && v ? v : def;
}
function nullStr(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}
function bool(v: unknown): boolean {
  return v === true;
}

function toTask(t: Item): TaskRecord {
  return {
    id:        str(t.id ?? t.taskId),
    title:     str(t.title),
    status:    str(t.status, "todo"),
    priority:  str(t.priority, "medium"),
    deadline:  nullStr(t.deadline),
    groupId:   nullStr(t.groupId),
    projectId: nullStr(t.projectId),
    ...(typeof t.repeat === "string" && t.repeat ? { repeat: t.repeat } : {}),
    ...(typeof t.templateId === "string" && t.templateId ? { templateId: t.templateId } : {}),
    ...(() => { const st = subStats(t); return st ? { sub: st } : {}; })(),
    // 2026-11-23：TaskMaster の先延ばしの回数と履歴（いつ・元の期限・新しい期限・理由）。ある時だけ
    ...(() => { const pp = Array.isArray(t.postpones) ? (t.postpones as unknown[]).filter((x) => x && typeof x === "object") as Item[] : []; return pp.length ? { postponed: pp.length, postpones: pp.slice(-10).map((x) => ({ at: str(x.at), from: str(x.from), to: str(x.to), ...(str(x.why) ? { why: str(x.why) } : {}) })) } : {}; })(),
  };
}

function toProject(p: Item): ProjectRecord {
  return {
    id:      str(p.id ?? p.projectId),
    title:   str(p.title),
    status:  str(p.status),
    endDate: nullStr(p.endDate),
  };
}

// ─────────────────────────────────────────────
// GET /taskmaster/tasks
// ─────────────────────────────────────────────

export async function handleTaskmasterTasks(req: Request, env: Env): Promise<Response> {
  // v1.81.0：?with_subtasks=1 でサブタスクの中身（id・名前・済み・見積もり・メモの頭）も返す。ふだんは数と進捗率だけ（毎朝の読みを軽く保つ）
  const withSubs = new URL(req.url).searchParams.get("with_subtasks") === "1";
  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
    return Response.json({ error: "env not configured" }, { status: 500 });
  }

  let token: string;
  try { token = await getFirestoreToken(env); }
  catch (e) {
    return Response.json({ error: "Firebase auth failed", detail: String(e) }, { status: 500 });
  }

  let items: Item[], projectsDoc: FSDoc;
  try {
    const layout = await readLayout(token, uid);
    projectsDoc = await fsGet(token, `users/${uid}/app_data/projects`);
    items = layout === "v2"
      ? await queryTasks(token, uid, "completed", { booleanValue: false })
      : expandValue(await fsGet(token, `users/${uid}/app_data/tasks`));
  } catch (e) {
    return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 });
  }

  const tasks = items
    .filter((t) => !bool(t.archived) && !bool(t.completed))
    .map((t) => (withSubs && subStats(t) ? { ...toTask(t), subtasks: subView(t) } : toTask(t)));

  const projects: ProjectRecord[] = expandValue(projectsDoc).map(toProject);

  return Response.json({ tasks, projects });
}

// ─────────────────────────────────────────────
// POST /taskmaster/tasks — タスク新規追加
// ─────────────────────────────────────────────

export type AddTaskInput = {
  title: string;
  status?: string;
  priority?: string;
  deadline?: string | null;
  groupId?: string | null;
  projectId?: string | null;
  /** 繰り返し（TaskMaster の画面と同じ値：daily／weekday／weekly／monthly。2026-10-22） */
  repeat?: string;
  /** テンプレの id（taskmaster__list_templates の id・2026-10-26）。画面の「テンプレで足す」と同じ中身で入る */
  template_id?: string;
  /** リンク（[{title,url}]・2026-11-07 v1.71.0）。マーケくんのチャットから足すとき、元のメッセージへ戻る住所 1 本。道具からは渡さない */
  links?: { title: string; url: string }[];
  /** サブタスク（[{title, minutes?}]・v1.81.0）。テンプレのチェックの後ろに足す。minutes は見積もり（分） */
  subtasks?: { title: string; minutes?: number }[];
  /** メモ（画面のメモのタブ・欄 notes・2026-11-30） */
  notes?: string;
  /** リマインド（v1.92.0・2026-11-13）：着手日の朝にメール／期限を過ぎたら毎朝メール。TaskMaster の画面の「リマインド」と同じ欄 */
  remindStart?: boolean;
  remindOverdue?: boolean;
  /** 着手の知らせの時刻（"HH:MM"・30 分ごと・空なら 07:00・v1.93.0） */
  remindAt?: string;
};

/** TaskMaster の繰り返しの値（taskmaster の src/lib/util.js の REPEAT と同じ・2026-10-22） */
export const REPEATS = ["daily", "weekday", "weekly", "monthly"] as const;
/** 繰り返しの次の回の期限（taskmaster の nextRepeatDate と同じ決まり） */
export function nextRepeatDate(dl: string, repeat: string): string | null {
  if (!repeat || !/^\d{4}-\d{2}-\d{2}$/.test(dl)) return null;
  const d = new Date(`${dl}T00:00:00Z`);
  if (repeat === "daily") d.setUTCDate(d.getUTCDate() + 1);
  else if (repeat === "weekday") {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 2);
  } else if (repeat === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  else if (repeat === "monthly") d.setUTCMonth(d.getUTCMonth() + 1);
  else return null;
  return d.toISOString().slice(0, 10);
}
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const dayGap = (from: string, to: string) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
const shiftDay = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** 次の回の着手日と期限（taskmaster の nextRepeatDates と同じ決まり・2026-11-07 にそろえた）。
 *  今日以前になるときは今日より後まで進める。着手日と期限のあいだの日数を保つ。着手日だけなら着手日だけ進める */
// 2026-11-23（TaskMaster の先延ばし）：先延ばしした回は、ずらす前の日付（repeatFrom）から数え、ずらした日より後にする（画面と同じ）
export function nextRepeatDates(t0: Item, todayStr: string): { deadline: string; startDate: string } | null {
  const rf = t0.repeatFrom && typeof t0.repeatFrom === "object" ? (t0.repeatFrom as Item) : null;
  const moved = rf ? String((isDay(t0.deadline) && t0.deadline) || (isDay(t0.startDate) && t0.startDate) || "") : "";
  const t: Item = moved ? { ...t0, deadline: typeof rf!.deadline === "string" ? rf!.deadline : "", startDate: typeof rf!.startDate === "string" ? rf!.startDate : "" } : t0;
  const floor = moved && moved > todayStr ? moved : todayStr;
  const repeat = typeof t.repeat === "string" ? t.repeat : "";
  const hasDl = isDay(t.deadline), hasStart = isDay(t.startDate);
  const anchor = hasDl ? (t.deadline as string) : hasStart ? (t.startDate as string) : todayStr;
  let d = nextRepeatDate(anchor, repeat);
  if (!d) return null;
  for (let i = 0; d && d <= floor && i < 1000; i++) d = nextRepeatDate(d, repeat);
  if (!d) return null;
  if (!hasDl && hasStart) return { deadline: "", startDate: d };
  if (!hasStart) return { deadline: d, startDate: typeof t.startDate === "string" ? t.startDate : "" };
  const gap = Math.max(0, dayGap(t.startDate as string, t.deadline as string));
  return { deadline: d, startDate: shiftDay(d, -gap) };
}
/** 次の回の名前（taskmaster の repeatNextId と同じ・2026-11-07）。元の名前＋日付で決まるので、2 回作っても 1 件 */
export const seriesOf = (t: Item) => String((typeof t.seriesId === "string" && t.seriesId) || t.id);
export const repeatNextId = (t: Item, nd: { deadline: string; startDate: string }) => `${seriesOf(t)}__r${nd.deadline || nd.startDate}`;
/** 済みにした繰り返しタスクの次の回（taskmaster の toggleDone と同じ形） */
export function nextRepeatTask(t: Item, todayStr: string): Item | null {
  const nd = nextRepeatDates(t, todayStr);
  if (!nd) return null;
  // サブタスクのメモはその回だけ（見積もりは持ち越す・画面と同じ 2026-11-12）
  const subs = Array.isArray(t.subtasks) ? (t.subtasks as unknown[]).map((x) => (x && typeof x === "object" ? (({ memo: _m, ...r }) => ({ ...r, done: false }))(x as Item) : x)) : [];
  return { ...t, id: repeatNextId(t, nd), seriesId: seriesOf(t), spawnedFrom: String(t.id), deadline: nd.deadline, startDate: nd.startDate,
    postpones: [], repeatFrom: null, // 先延ばしの記録はその回だけ（2026-11-23）
    completed: false, status: "todo", doneAt: "", completedAt: "", archived: false,
    order: typeof t.order === "number" ? t.order + 1 : t.order, subtasks: subs, labels: [], waitFor: "", doneWhen: "",
    // テンプレ付きはメモ＝その回の記録なので、次の回はまっさら（画面の toggleDone と同じ・2026-10-26）
    ...(typeof t.templateId === "string" && t.templateId ? { notes: "" } : {}) };
}

// v1.16.0：新しいタスクの形はここ 1 か所で作る（taskmaster__add_task と LINE タスク秘書が同じ形で書くため）
export function buildNewTask(body: AddTaskInput, now = new Date()): Item {
  return {
    id:        crypto.randomUUID(),
    title:     body.title.trim(),
    status:    body.status ?? "todo",
    priority:  body.priority ?? "medium",
    deadline:  body.deadline ?? null,
    groupId:   body.groupId ?? null,
    projectId: body.projectId ?? null,
    archived:  false,
    completed: false,
    createdAt: now.toISOString().slice(0, 10),
    ...(body.repeat ? { repeat: body.repeat } : {}),
    ...(Array.isArray(body.links) && body.links.length ? { links: body.links.slice(0, 5) } : {}),
    ...(body.remindStart === true ? { remindStart: true } : {}),
    ...(body.remindOverdue === true ? { remindOverdue: true } : {}),
    ...(typeof body.remindAt === "string" && /^\d{2}:(00|30)$/.test(body.remindAt) ? { remindAt: body.remindAt } : {}),
  };
}

// v1.16.0：1 本ずつの置き場（v2）へ書く文書の中身。メモ以外の空の欄は add_task と同じ
// v1.46.0：テンプレで足したときはチェックの並びとリンクを持つので、渡された分は残す
export function newTaskDocFields(task: Item, notes = ""): Item {
  return { ...task, doneAt: "", subtasks: Array.isArray(task.subtasks) ? task.subtasks : [], notes, links: Array.isArray(task.links) ? task.links : [] };
}

// ─────────────────────────────────────────────
// テンプレ（2026-10-26・TaskMaster の app_data/templates。画面の src/lib/templates.js と同じ中身）
// ─────────────────────────────────────────────
const PRIORITIES = ["high", "medium", "low"];
const tplStr = (v: unknown) => (typeof v === "string" ? v : "");
const subTitleOf = (s: unknown): string => {
  if (typeof s === "string") return s;
  if (s && typeof s === "object") { const o = s as Item; return tplStr(o.title) || tplStr(o.text) || tplStr(o.name); }
  return "";
};

/** テンプレの一覧を読む。文書が無ければ空（画面でまだ 1 つも作っていない） */
export async function readTemplates(token: string, uid: string): Promise<Item[]> {
  const doc = await fsGetOrNull(token, `users/${uid}/app_data/templates`);
  if (!doc) return [];
  return expandValue(doc).filter((t) => t && typeof t.id === "string" && !t.archived);
}

/** Claude に見せる形（進め方は頭の 300 字・チェックは名前だけ） */
export function templateSummary(t: Item) {
  const subs = Array.isArray(t.subtasks) ? t.subtasks.map(subTitleOf).filter((x) => x.trim()) : [];
  const howto = tplStr(t.howto);
  return {
    id: tplStr(t.id), title: tplStr(t.title), keywords: tplStr(t.keywords),
    howto: howto.length > 300 ? howto.slice(0, 300) + "…" : howto,
    subtasks: subs, priority: PRIORITIES.includes(tplStr(t.priority)) ? tplStr(t.priority) : "medium",
    groupId: tplStr(t.groupId) || null, projectId: tplStr(t.projectId) || null,
  };
}

/** 新しいタスクにテンプレの中身を入れる（画面の fieldsFromTemplate と同じ：重要度・まっさらのチェック・リンク・進め方の写し。
 *  重要度・時間帯・プロジェクトは呼んだ側が指定していればそちらを使う） */
export function withTemplate(task: Item, tpl: Item, body: AddTaskInput): Item {
  // v1.81.0：見積もり（est）もテンプレから写す（画面の freshSubs と同じ）
  const subs = (Array.isArray(tpl.subtasks) ? tpl.subtasks : []).map((s) => ({ title: subTitleOf(s), est: s && typeof s === "object" ? subEstOf((s as Item).est) : 0 }))
    .filter((x) => x.title.trim())
    .map(({ title, est }) => ({ id: crypto.randomUUID().slice(0, 7), title, done: false, ...(est ? { est } : {}) }));
  const links = (Array.isArray(tpl.links) ? tpl.links : [])
    .filter((l): l is Item => !!l && typeof l === "object" && typeof (l as Item).url === "string" && !!(l as Item).url)
    .map((l) => ({ url: tplStr(l.url), label: tplStr(l.label) }));
  const out: Item = { ...task, templateId: tplStr(tpl.id), howto: tplStr(tpl.howto), subtasks: subs, links };
  if (body.priority === undefined && PRIORITIES.includes(tplStr(tpl.priority))) out.priority = tplStr(tpl.priority);
  if (body.groupId === undefined && tplStr(tpl.groupId)) out.groupId = tplStr(tpl.groupId);
  if (body.projectId === undefined && tplStr(tpl.projectId)) out.projectId = tplStr(tpl.projectId);
  return out;
}

export async function handleTaskmasterTemplates(env: Env): Promise<Response> {
  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) return Response.json({ error: "env not configured" }, { status: 500 });
  let token: string;
  try { token = await getFirestoreToken(env); } catch (e) { return Response.json({ error: "Firebase auth failed", detail: String(e) }, { status: 500 }); }
  try {
    const list = await readTemplates(token, uid);
    const rows = list.map(templateSummary).sort((a, b) => a.title.localeCompare(b.title, "ja"));
    return Response.json({ ok: true, count: rows.length, templates: rows });
  } catch (e) { return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 }); }
}

export async function handleTaskmasterAddTask(req: Request, env: Env): Promise<Response> {
  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
    return Response.json({ error: "env not configured" }, { status: 500 });
  }

  let body: AddTaskInput;
  try {
    body = await req.json() as AddTaskInput;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
    return Response.json({ error: "title is required" }, { status: 400 });
  }

  let token: string;
  try { token = await getFirestoreToken(env); }
  catch (e) {
    return Response.json({ error: "Firebase auth failed", detail: String(e) }, { status: 500 });
  }

  let layout: Layout;
  try { layout = await readLayout(token, uid); }
  catch (e) { return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 }); }
  if (layout === "migrating") return Response.json(MIGRATING, { status: 503 });

  // 新規タスクオブジェクト（v1.16.0：形は buildNewTask の 1 か所）
  let newTask = buildNewTask(body);

  // v1.46.0：テンプレを指定したら、その中身を入れる。見つからなければ足さずに知らせる（黙ってテンプレ無しで入れない）
  if (body.template_id !== undefined && body.template_id !== null && body.template_id !== "") {
    let tpl: Item | undefined;
    try { tpl = (await readTemplates(token, uid)).find((t) => t.id === body.template_id); }
    catch (e) { return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 }); }
    if (!tpl) return Response.json({ error: "template not found", detail: "taskmaster__list_templates の id を渡してください。タスクは足していません" }, { status: 400 });
    newTask = withTemplate(newTask, tpl, body);
  }
  // v1.81.0：渡されたサブタスク（見積もり付き）を後ろに足す
  const extra = newSubs(body.subtasks, () => crypto.randomUUID().slice(0, 7));
  if (extra.length) newTask = { ...newTask, subtasks: [...(Array.isArray(newTask.subtasks) ? newTask.subtasks : []), ...extra] };
  // 2026-11-30：メモ（画面のメモのタブと同じ欄 notes）
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  try {
    if (layout === "v2") {
      // 1 本の文書を足すだけ（ほかのタスクは読まない・書かない）
      await patchTask(token, uid, newTask.id as string, newTaskDocFields(newTask, notes));
    } else {
      const existingItems = expandValue(await fsGet(token, `users/${uid}/app_data/tasks`));
      await fsPatch(token, `users/${uid}/app_data/tasks`, { value: toFVal([...existingItems, notes ? { ...newTask, notes } : newTask]) }, ["value"]);
    }
  } catch (e) {
    return Response.json({ error: "Firestore write failed", detail: String(e) }, { status: 500 });
  }

  return Response.json({ ok: true, task: toTask(newTask), ...(notes ? { notes: notesHead(notes) } : {}), ...(subStats(newTask) ? { subtasks: subView(newTask) } : {}) }, { status: 201 });
}

// ─────────────────────────────────────────────
// POST /taskmaster/tasks/update — タスク更新
// v0.16.0 で追加
// ─────────────────────────────────────────────

type UpdateTaskInput = {
  task_id: string;
  title?: string;
  status?: string;
  priority?: string;
  deadline?: string | null;
  archived?: boolean;
  projectId?: string | null;
  groupId?: string | null;
  /** 繰り返し（daily／weekday／weekly／monthly、空で解除・2026-10-22） */
  repeat?: string;
  /** サブタスクの見積もり（v1.81.0）。subtask は id か名前、minutes は分（0 で消す） */
  subtask_est?: EstInput[];
  /** メモを置き換える（2026-11-30） */
  notes?: string;
  /** メモの末尾に足す（2026-11-30・今のメモは残す） */
  notes_add?: string;
  /** サブタスクを足す・名前を変える・消す・別のタスクへ移す（2026-11-30） */
  sub_ops?: SubOp[];
};

export async function handleTaskmasterUpdateTask(req: Request, env: Env): Promise<Response> {
  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
    return Response.json({ error: "env not configured" }, { status: 500 });
  }

  let body: UpdateTaskInput;
  try {
    body = await req.json() as UpdateTaskInput;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.task_id || typeof body.task_id !== "string") {
    return Response.json({ error: "task_id is required" }, { status: 400 });
  }
  if (body.notes !== undefined && body.notes_add !== undefined) {
    return Response.json({ error: "notes と notes_add は同時に渡せません", note: "何も書いていません" }, { status: 400 });
  }
  const hasOps = Array.isArray(body.sub_ops) && body.sub_ops.length > 0;

  let token: string;
  try { token = await getFirestoreToken(env); }
  catch (e) {
    return Response.json({ error: "Firebase auth failed", detail: String(e) }, { status: 500 });
  }

  let layout: Layout;
  try { layout = await readLayout(token, uid); }
  catch (e) { return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 }); }
  if (layout === "migrating") return Response.json(MIGRATING, { status: 503 });
  if (hasOps && layout !== "v2") return Response.json({ error: "sub_ops は 1 本ずつの置き場（v2）でだけ使えます", note: "何も書いていません" }, { status: 400 });

  if (layout === "v2") {
    // 1 本の文書の、渡された欄だけを書く。状態を変えたときは画面と同じく完了の印と終わった日もそろえる
    let current: FSDoc | null;
    try { current = await fsGetOrNull(token, `users/${uid}/tm_tasks/${encodeURIComponent(body.task_id)}`); }
    catch (e) { return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 }); }
    if (!current) return Response.json({ error: "task not found", task_id: body.task_id }, { status: 404 });
    const fields: Item = {};
    for (const k of ["title", "status", "priority", "deadline", "archived", "projectId", "groupId", "repeat"] as const) {
      if (body[k] !== undefined) fields[k] = body[k];
    }
    // 2026-11-30：メモ。notes は置き換え、notes_add は今のメモの末尾に足す
    if (typeof body.notes === "string") fields.notes = body.notes.trim();
    else if (typeof body.notes_add === "string") fields.notes = appendNotes(docToItem(current).notes, body.notes_add);
    // 2026-11-30：サブタスクの直し（足す・名前・消す・移す）。決まらないものが 1 つでもあれば何も書かない
    let moving: { to: string; items: Item[] } | null = null;
    let targetDoc: FSDoc | null = null;
    let targetSubs: Item[] | null = null;
    if (hasOps) {
      const r = applySubOps(docToItem(current), body.sub_ops!, () => crypto.randomUUID().slice(0, 7));
      if (!r.ok) return Response.json({ error: r.error, detail: r.detail, subtasks: subView(docToItem(current)), note: "何も書いていません" }, { status: 400 });
      fields.subtasks = r.subtasks;
      moving = r.moving;
      if (moving) {
        try { targetDoc = await fsGetOrNull(token, `users/${uid}/tm_tasks/${encodeURIComponent(moving.to)}`); }
        catch (e) { return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 }); }
        if (!targetDoc) return Response.json({ error: "move の先のタスクが見つかりません", to_task: moving.to, note: "何も書いていません" }, { status: 404 });
        targetSubs = appendSubs(docToItem(targetDoc), moving.items, () => crypto.randomUUID().slice(0, 7));
      }
    }
    // v1.81.0：サブタスクの見積もり。決まらないものが 1 つでもあれば何も書かない（sub_ops のあとの並びに当てる）
    const hasEst = Array.isArray(body.subtask_est) && body.subtask_est.length > 0;
    if (hasEst) {
      const base = { ...docToItem(current), ...(fields.subtasks ? { subtasks: fields.subtasks } : {}) };
      const r = applySubEst(base, body.subtask_est!);
      if (!r.ok) return Response.json({ error: r.error, detail: r.detail, subtasks: subView(base), note: "何も書いていません" }, { status: 400 });
      fields.subtasks = r.subtasks;
    }
    if (body.status !== undefined) {
      fields.completed = body.status === "done";
      fields.doneAt = body.status === "done" ? tokyoToday() : "";
      // v1.15.0：終わった時刻（日本時間の ISO・例 2026-10-13T20:55:12+09:00）。すでに完了で時刻があるときは前の時刻を残す
      const cur = docToItem(current);
      if (body.status !== "done") fields.completedAt = "";
      else if (!(cur.completed === true && typeof cur.completedAt === "string" && cur.completedAt)) fields.completedAt = tokyoNowIso();
    }
    if (hasOps) {
      // 元と先をまとめて 1 回で書く。読んだあとに画面で直されていたら何も書かずに返す
      const writes = [{ doc: current, fields }, ...(targetDoc && targetSubs ? [{ doc: targetDoc, fields: { subtasks: targetSubs } as Item }] : [])];
      let r: "ok" | "conflict";
      try { r = await commitTaskDocs(token, writes); }
      catch (e) { return Response.json({ error: "Firestore write failed", detail: String(e), note: "何も書いていません" }, { status: 500 }); }
      if (r === "conflict") return Response.json({ error: "conflict", note: "読んだあとに TaskMaster の画面で直されたので、何も書いていません。もう一度呼んでください" }, { status: 409 });
    } else {
      try { await patchTask(token, uid, body.task_id, fields); }
      catch (e) { return Response.json({ error: "Firestore write failed", detail: String(e) }, { status: 500 }); }
    }
    // 2026-10-22：繰り返しタスクを済みにしたら次の回を作る（TaskMaster の画面で済みにしたときと同じ）。もう済みだったものは作らない
    const curItem = docToItem(current);
    let nextTask: Item | null = null;
    if (body.status === "done" && !(curItem.completed === true || curItem.status === "done")) {
      nextTask = nextRepeatTask({ ...curItem, ...fields, id: body.task_id }, tokyoToday());
      if (nextTask) {
        // 2026-11-07：同じ名前の次の回がもうあれば作らない（画面と道具の両方から完了にしても 1 件）
        try {
          const exists = await fsGetOrNull(token, `users/${uid}/tm_tasks/${encodeURIComponent(nextTask.id as string)}`);
          if (exists) nextTask = docToItem(exists);
          else await patchTask(token, uid, nextTask.id as string, nextTask);
        }
        catch (e) { return Response.json({ error: "next repeat write failed", detail: String(e) }, { status: 500 }); }
      }
    }
    const after = { ...curItem, ...fields };
    return Response.json({
      ok: true, task: toTask(after),
      ...(fields.notes !== undefined ? { notes: notesHead(fields.notes) } : {}),
      ...(hasEst || hasOps ? { subtasks: subView(after) } : {}),
      ...(targetDoc && targetSubs ? { moved_to: { task: toTask({ ...docToItem(targetDoc), subtasks: targetSubs }), subtasks: subView({ subtasks: targetSubs }) } } : {}),
      ...(nextTask ? { next: toTask(nextTask) } : {}),
    });
  }

  let tasksDoc: FSDoc;
  try {
    tasksDoc = await fsGet(token, `users/${uid}/app_data/tasks`);
  } catch (e) {
    return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 });
  }

  const existingItems = expandValue(tasksDoc);
  const targetIndex = existingItems.findIndex((t) => t.id === body.task_id);
  if (targetIndex === -1) {
    return Response.json({ error: "task not found", task_id: body.task_id }, { status: 404 });
  }

  // 指定フィールドのみ上書き（未指定フィールドは既存値を保持）
  const updated: Item = { ...existingItems[targetIndex] };
  if (body.title     !== undefined) updated.title     = body.title;
  if (body.status    !== undefined) updated.status    = body.status;
  if (body.priority  !== undefined) updated.priority  = body.priority;
  if (body.deadline  !== undefined) updated.deadline  = body.deadline;
  if (body.archived  !== undefined) updated.archived  = body.archived;
  if (body.projectId !== undefined) updated.projectId = body.projectId;
  if (body.groupId   !== undefined) updated.groupId   = body.groupId;
  if (body.repeat    !== undefined) updated.repeat    = body.repeat;
  if (typeof body.notes === "string") updated.notes = body.notes.trim();
  else if (typeof body.notes_add === "string") updated.notes = appendNotes(updated.notes, body.notes_add);
  if (Array.isArray(body.subtask_est) && body.subtask_est.length) {
    const r = applySubEst(updated, body.subtask_est);
    if (!r.ok) return Response.json({ error: r.error, detail: r.detail, subtasks: subView(updated), note: "何も書いていません" }, { status: 400 });
    updated.subtasks = r.subtasks;
  }

  const updatedItems = [...existingItems];
  updatedItems[targetIndex] = updated;
  // 2026-10-22：繰り返しタスクを済みにしたら次の回を足す（古い置き場でも同じ）
  const wasDone = existingItems[targetIndex].completed === true || existingItems[targetIndex].status === "done";
  const legacyNext = body.status === "done" && !wasDone ? nextRepeatTask(updated, tokyoToday()) : null;
  if (legacyNext && !existingItems.some((t) => t.id === legacyNext.id)) updatedItems.push(legacyNext);

  // Firestore に書き戻す（value フィールドのみ updateMask）
  try {
    await fsPatch(
      token,
      `users/${uid}/app_data/tasks`,
      { value: toFVal(updatedItems) },
      ["value"]
    );
  } catch (e) {
    return Response.json({ error: "Firestore write failed", detail: String(e) }, { status: 500 });
  }

  return Response.json({ ok: true, task: toTask(updated) });
}

// ─────────────────────────────────────────────
// GET /taskmaster/diag — 認証必須・変換サンプル付き
// ─────────────────────────────────────────────

export async function handleTaskmasterDiag(_req: Request, env: Env): Promise<Response> {
  const result: Record<string, unknown> = {};

  result.env = {
    NAOKI_UID:               env.NAOKI_UID ? `set (${env.NAOKI_UID.length} chars)` : "NOT SET",
    FIREBASE_SA_EMAIL:       env.FIREBASE_SA_EMAIL ? `set → ${env.FIREBASE_SA_EMAIL}` : "NOT SET",
    FIREBASE_SA_PRIVATE_KEY: env.FIREBASE_SA_PRIVATE_KEY
      ? `set (${env.FIREBASE_SA_PRIVATE_KEY.length} chars)` : "NOT SET",
  };

  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
    result.conclusion = "STOP: 環境変数が未設定。";
    return Response.json(result);
  }

  let token: string;
  try { token = await getFirestoreToken(env); result.firebase_auth = "OK"; }
  catch (e) { result.firebase_auth = `FAILED: ${String(e)}`; return Response.json(result); }

  // tasks ドキュメント取得 + 変換処理を実行してサンプルを表示
  try {
    const layout = await readLayout(token, uid);
    const allItems = layout === "v2"
      ? await queryTasks(token, uid, "completed", { booleanValue: false })
      : expandValue(await fsGet(token, `users/${uid}/app_data/tasks`));
    const active   = allItems.filter((t) => !bool(t.archived) && !bool(t.completed));
    const mapped   = active.slice(0, 5).map(toTask);

    result.tasks = {
      layout,
      total_in_array:   layout === "v2" ? null : allItems.length,
      active_count:     active.length,
      sample_converted: mapped,
    };
  } catch (e) {
    result.tasks = { error: String(e) };
  }

  // projects ドキュメント取得
  try {
    const projectsDoc = await fsGet(token, `users/${uid}/app_data/projects`);
    const allProjects = expandValue(projectsDoc);
    result.projects = {
      total_count:      allProjects.length,
      sample_converted: allProjects.slice(0, 3).map(toProject),
    };
  } catch (e) {
    result.projects = { error: String(e) };
  }

  result.conclusion = "tasks.active_count > 0 かつ sample_converted に正しいデータが入っていれば /taskmaster/tasks も正常に動作します。";

  return Response.json(result);
}
// ─────────────────────────────────────────────
// POST /taskmaster/projects — プロジェクト新規作成
// v0.21.0 で追加（依頼書：de27238b-8526-4529-9e7c-a26667d506e4）
// ─────────────────────────────────────────────

type CreateProjectInput = {
  title: string;
  status?: string;
  endDate?: string | null;
};

export async function handleTaskmasterCreateProject(req: Request, env: Env): Promise<Response> {
  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
    return Response.json({ error: "env not configured" }, { status: 500 });
  }

  let body: CreateProjectInput;
  try {
    body = await req.json() as CreateProjectInput;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
    return Response.json({ error: "title is required" }, { status: 400 });
  }

  let token: string;
  try { token = await getFirestoreToken(env); }
  catch (e) {
    return Response.json({ error: "Firebase auth failed", detail: String(e) }, { status: 500 });
  }

  // 既存プロジェクト配列を取得
  let projectsDoc: FSDoc;
  try {
    projectsDoc = await fsGet(token, `users/${uid}/app_data/projects`);
  } catch (e) {
    return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 });
  }

  const existingItems = expandValue(projectsDoc);

  // 新規プロジェクトオブジェクト
  const newProject: Item = {
    id:        crypto.randomUUID(),
    title:     body.title.trim(),
    status:    body.status ?? "active",
    endDate:   body.endDate ?? null,
    createdAt: new Date().toISOString().slice(0, 10),
  };

  const updatedItems = [...existingItems, newProject];

  try {
    await fsPatch(
      token,
      `users/${uid}/app_data/projects`,
      { value: toFVal(updatedItems) },
      ["value"]
    );
  } catch (e) {
    return Response.json({ error: "Firestore write failed", detail: String(e) }, { status: 500 });
  }

  return Response.json({ ok: true, project: toProject(newProject) }, { status: 201 });
}

// ─────────────────────────────────────────────
// POST /taskmaster/projects/delete — プロジェクト削除
// v0.21.0 で追加（依頼書：de27238b-8526-4529-9e7c-a26667d506e4）
// 配下タスクの projectId は null にリセット（カスケード削除なし）
// ─────────────────────────────────────────────

type DeleteProjectInput = {
  project_id: string;
};

export async function handleTaskmasterDeleteProject(req: Request, env: Env): Promise<Response> {
  const uid = env.NAOKI_UID;
  if (!uid || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
    return Response.json({ error: "env not configured" }, { status: 500 });
  }

  let body: DeleteProjectInput;
  try {
    body = await req.json() as DeleteProjectInput;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.project_id || typeof body.project_id !== "string") {
    return Response.json({ error: "project_id is required" }, { status: 400 });
  }

  let token: string;
  try { token = await getFirestoreToken(env); }
  catch (e) {
    return Response.json({ error: "Firebase auth failed", detail: String(e) }, { status: 500 });
  }

  let layout: Layout;
  try { layout = await readLayout(token, uid); }
  catch (e) { return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 }); }
  if (layout === "migrating") return Response.json(MIGRATING, { status: 503 });

  // projects・tasks を並行取得
  let projectsDoc: FSDoc, tasksDoc: FSDoc | null = null, linked: Item[] = [];
  try {
    projectsDoc = await fsGet(token, `users/${uid}/app_data/projects`);
    if (layout === "v2") linked = await queryTasks(token, uid, "projectId", { stringValue: body.project_id });
    else tasksDoc = await fsGet(token, `users/${uid}/app_data/tasks`);
  } catch (e) {
    return Response.json({ error: "Firestore fetch failed", detail: String(e) }, { status: 500 });
  }

  const existingProjects = expandValue(projectsDoc);
  const targetIndex = existingProjects.findIndex((p) => p.id === body.project_id);
  if (targetIndex === -1) {
    return Response.json({ error: "project not found", project_id: body.project_id }, { status: 404 });
  }

  // プロジェクトを配列から除外
  const updatedProjects = existingProjects.filter((p) => p.id !== body.project_id);

  if (layout === "v2") {
    // 配下のタスクは 1 本ずつ projectId だけを空にする
    try {
      await fsPatch(token, `users/${uid}/app_data/projects`, { value: toFVal(updatedProjects) }, ["value"]);
      for (const t of linked) await patchTask(token, uid, String(t.id), { projectId: null });
    } catch (e) {
      return Response.json({ error: "Firestore write failed", detail: String(e) }, { status: 500 });
    }
    return Response.json({ ok: true, deleted: body.project_id, tasks_reset: linked.length });
  }

  // 配下タスクの projectId を null にリセット
  const existingTasks = expandValue(tasksDoc as FSDoc);
  const updatedTasks = existingTasks.map((t) =>
    t.projectId === body.project_id ? { ...t, projectId: null } : t
  );
  const resetCount = existingTasks.filter((t) => t.projectId === body.project_id).length;

  // projects・tasks を並行書き戻し
  try {
    await Promise.all([
      fsPatch(token, `users/${uid}/app_data/projects`, { value: toFVal(updatedProjects) }, ["value"]),
      fsPatch(token, `users/${uid}/app_data/tasks`,    { value: toFVal(updatedTasks) },    ["value"]),
    ]);
  } catch (e) {
    return Response.json({ error: "Firestore write failed", detail: String(e) }, { status: 500 });
  }

  return Response.json({ ok: true, deleted: body.project_id, tasks_reset: resetCount });
}
