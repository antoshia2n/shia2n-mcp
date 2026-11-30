/**
 * TaskMaster のサブタスクの見積もり時間と進捗率（2026-11-12 開発部・Naoki「見積もり時間は読み書きできたほうがいいかもね」）。
 * 画面の taskmaster src/lib/util.js の subStats・subEstOf と同じ決まり。画面とずれたら画面が正本。
 *   - 見積もりはサブタスクの欄 est（分・正の整数）
 *   - 進捗率：全部のサブタスクに見積もりがあれば時間で（済んだ分 ÷ 合計）、1 件でも空なら件数で
 *   - サブタスクは古い形（文字だけ・text／name・completed）も読む
 */
type Item = Record<string, unknown>;

export const subEstOf = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= 100000 ? n : 0;
};
const asObj = (s: unknown): Item => (s && typeof s === "object" ? (s as Item) : { title: String(s ?? ""), done: false });
export const subTitle = (s: unknown): string => {
  const o = asObj(s);
  for (const k of ["title", "text", "name"]) if (typeof o[k] === "string") return o[k] as string;
  return "";
};
export const subDone = (s: unknown): boolean => { const o = asObj(s); return !!(o.done ?? o.completed); };
export const subList = (t: Item): Item[] => (Array.isArray(t.subtasks) ? (t.subtasks as unknown[]).filter((s) => s != null).map(asObj) : []);

export type SubStats = { n: number; done: number; pct: number; by: "time" | "count"; est_total: number; est_left: number; missing: number };
export function subStats(t: Item): SubStats | null {
  const list = subList(t), n = list.length;
  if (!n) return null;
  const done = list.filter(subDone).length;
  const total = list.reduce((a, s) => a + subEstOf(s.est), 0);
  const left = list.filter((s) => !subDone(s)).reduce((a, s) => a + subEstOf(s.est), 0);
  const missing = list.filter((s) => !subEstOf(s.est)).length;
  const byTime = missing === 0 && total > 0;
  const pct = byTime ? Math.round(((total - left) / total) * 100) : Math.round((done / n) * 100);
  return { n, done, pct, by: byTime ? "time" : "count", est_total: total, est_left: left, missing };
}

/** Claude に見せるサブタスクの形（メモは頭の 200 字） */
export function subView(t: Item) {
  return subList(t).map((s, i) => {
    const est = subEstOf(s.est), memo = typeof s.memo === "string" ? s.memo : "";
    return {
      id: typeof s.id === "string" && s.id ? s.id : `#${i + 1}`,
      title: subTitle(s), done: subDone(s),
      ...(est ? { est } : {}),
      ...(memo.trim() ? { memo: memo.length > 200 ? memo.slice(0, 200) + "…" : memo } : {}),
    };
  });
}

export type EstInput = { subtask: string; minutes: number };
/**
 * 見積もりを入れる。subtask は id（subView の id。古い形で id が無いものは「#番号」）か名前（前後の空白は無視・同じ名前が 2 つあれば止める）。
 * minutes が 0 なら見積もりを消す。見つからない・決まらないものが 1 つでもあれば何も変えずに知らせる（一部だけ書かない）。
 */
export function applySubEst(t: Item, edits: EstInput[]): { ok: true; subtasks: Item[] } | { ok: false; error: string; detail: string[] } {
  const list = subList(t).map((s) => ({ ...s }));
  const bad: string[] = [];
  for (const e of edits) {
    const key = String(e?.subtask ?? "").trim();
    const m = Math.round(Number(e?.minutes));
    if (!Number.isFinite(m) || m < 0 || m > 100000) { bad.push(`「${key}」の minutes が数でない（0 で消す）`); continue; }
    let idx = -1;
    const num = /^#(\d+)$/.exec(key);
    if (num) idx = Number(num[1]) - 1 < list.length ? Number(num[1]) - 1 : -1;
    if (idx < 0) idx = list.findIndex((s) => s.id === key);
    if (idx < 0) {
      const hits = list.map((s, i) => (subTitle(s).trim() === key ? i : -1)).filter((i) => i >= 0);
      if (hits.length > 1) { bad.push(`「${key}」という名前が ${hits.length} つある（id で指定）`); continue; }
      idx = hits.length ? hits[0] : -1;
    }
    if (idx < 0) { bad.push(`「${key}」が見つからない`); continue; }
    if (m > 0) list[idx].est = m; else delete list[idx].est;
  }
  if (bad.length) return { ok: false, error: "subtask not found", detail: bad };
  return { ok: true, subtasks: list };
}

/** 足すサブタスク（add_task の subtasks）。名前の空なものは捨てる */
export function newSubs(input: unknown, newId: () => string): Item[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((s) => (typeof s === "string" ? { title: s } : (s as Item) || {}))
    .map((s) => ({ title: String(s.title ?? "").trim(), est: subEstOf(s.minutes ?? s.est) }))
    .filter((s) => s.title)
    .map((s) => ({ id: newId(), title: s.title, done: false, ...(s.est ? { est: s.est } : {}) }));
}

// ─────────────────────────────────────────────
// 2026-11-30 開発部（統括の依頼・台帳 #138・Naoki OK 12:34）：題名の上限とサブタスクの直し
// ─────────────────────────────────────────────

/** 題名の上限。全角も半角も 1 字と数える（Naoki OK「30字」） */
export const TITLE_MAX = 30;
export const titleLen = (s: string): number => [...s.trim()].length;
/** 上限を超えていれば知らせる中身、超えていなければ null。何も書かずに返すための確かめ */
export function titleTooLong(title: unknown): Record<string, unknown> | null {
  if (typeof title !== "string") return null;
  const n = titleLen(title);
  if (n <= TITLE_MAX) return null;
  return { error: "title too long", 字数: n, 上限: TITLE_MAX, note: `何も書いていません。題名を ${TITLE_MAX} 字以内に縮め、詳しいことは notes（メモ）に入れて呼び直してください` };
}

/** メモの頭（返す値に添える） */
export const notesHead = (v: unknown): string => {
  const s = typeof v === "string" ? v : "";
  return s.length > 200 ? s.slice(0, 200) + "…" : s;
};

/** 今のメモに足す（間は改行 1 つ）。今のメモが空なら足す文だけ */
export function appendNotes(cur: unknown, add: string): string {
  const base = typeof cur === "string" ? cur.trimEnd() : "";
  const a = add.trim();
  if (!a) return base;
  return base ? `${base}\n${a}` : a;
}

export type SubOp = { op: "add" | "rename" | "remove" | "move"; id?: string; title?: string; minutes?: number; to_task?: string };
export type SubOpsResult =
  | { ok: true; subtasks: Item[]; moving: { to: string; items: Item[] } | null }
  | { ok: false; error: string; detail: string[] };

/**
 * サブタスクを足す・名前を変える・消す・別のタスクへ移す。
 * id は list_tasks の with_subtasks の id（古い形で id が無いものは「#番号」）。番号は直す前の並びで数える。
 * 1 つのサブタスクに 2 つの直しは当てない。移す先は 1 回に 1 つのタスクだけ（同じタスクへは移さない）。
 * 決まらないものが 1 つでもあれば何も変えずに知らせる（一部だけ書かない）。移すものは済みの印・見積もり・メモをそのまま持っていく。
 */
export function applySubOps(t: Item, ops: SubOp[], newId: () => string): SubOpsResult {
  const list = subList(t).map((s) => ({ ...s }));
  const bad: string[] = [];
  const touched = new Map<number, string>();
  const renames = new Map<number, string>();
  const gone = new Set<number>();
  const moveIdx: number[] = [];
  const adds: Item[] = [];
  let to: string | null = null;
  const find = (key: string): number => {
    const num = /^#(\d+)$/.exec(key);
    if (num) { const i = Number(num[1]) - 1; return i >= 0 && i < list.length ? i : -1; }
    return list.findIndex((s) => s.id === key);
  };
  for (const o of ops) {
    const op = o?.op;
    if (op === "add") {
      const title = String(o.title ?? "").trim();
      if (!title) { bad.push("add に title が無い"); continue; }
      const est = subEstOf(o.minutes);
      adds.push({ id: newId(), title, done: false, ...(est ? { est } : {}) });
      continue;
    }
    if (op !== "rename" && op !== "remove" && op !== "move") { bad.push(`op「${String(op)}」は使えない（add・rename・remove・move）`); continue; }
    const key = String(o.id ?? "").trim();
    if (!key) { bad.push(`${op} に id が無い`); continue; }
    const idx = find(key);
    if (idx < 0) { bad.push(`id「${key}」が見つからない`); continue; }
    if (touched.has(idx)) { bad.push(`id「${key}」に ${touched.get(idx)} と ${op} の 2 つを当てている`); continue; }
    touched.set(idx, op);
    if (op === "rename") {
      const title = String(o.title ?? "").trim();
      if (!title) { bad.push(`rename「${key}」に title が無い`); continue; }
      renames.set(idx, title);
    } else if (op === "remove") {
      gone.add(idx);
    } else {
      const dest = String(o.to_task ?? "").trim();
      if (!dest) { bad.push(`move「${key}」に to_task が無い`); continue; }
      if (dest === String(t.id ?? "")) { bad.push(`move「${key}」の to_task が同じタスク`); continue; }
      if (to && to !== dest) { bad.push("移す先は 1 回に 1 つのタスクだけ"); continue; }
      to = dest;
      gone.add(idx);
      moveIdx.push(idx);
    }
  }
  if (bad.length) return { ok: false, error: "sub_ops not applied", detail: bad };
  for (const [i, title] of renames) list[i].title = title;
  const items = moveIdx.map((i) => list[i]);
  const subtasks = [...list.filter((_, i) => !gone.has(i)), ...adds];
  return { ok: true, subtasks, moving: to ? { to, items } : null };
}

/** 移す先の後ろに足す。先に同じ id があれば新しい id を振る */
export function appendSubs(target: Item, items: Item[], newId: () => string): Item[] {
  const cur = subList(target).map((s) => ({ ...s }));
  const ids = new Set(cur.map((s) => s.id).filter(Boolean));
  const add = items.map((s) => {
    const id = typeof s.id === "string" && s.id && !ids.has(s.id) ? s.id : newId();
    ids.add(id);
    return { ...s, id };
  });
  return [...cur, ...add];
}

/**
 * 2026-11-30 午後（統括の依頼・台帳 #138）：sub_ops を JSON の文字でも受け取る（haAku の changes_json と同じ）。
 * つなぎ直していないチャットや、配列を文字にして送る道具からは、配列が文字で届くため。
 * 読めない・配列でない・51 件以上・中に物でないものがあれば止める（何も書かない）。中身の確かめは applySubOps が持つ
 */
export function parseSubOpsJson(input: unknown): { ok: true; ops: SubOp[] } | { ok: false; error: string } {
  if (typeof input !== "string") return { ok: false, error: "sub_ops_json は JSON の文字で渡してください" };
  if (new TextEncoder().encode(input).byteLength > 20000) return { ok: false, error: "sub_ops_json は 20KB 以内で渡してください" };
  let v: unknown;
  try { v = JSON.parse(input); } catch { return { ok: false, error: "sub_ops_json が JSON として読めません" }; }
  if (!Array.isArray(v)) return { ok: false, error: "sub_ops_json は配列（[ ... ]）で渡してください" };
  if (v.length > 50) return { ok: false, error: "sub_ops は 1 回に 50 件まで" };
  if (v.some((o) => !o || typeof o !== "object" || Array.isArray(o))) return { ok: false, error: "sub_ops_json の中は {\"op\": ...} の形だけにしてください" };
  return { ok: true, ops: v as SubOp[] };
}
