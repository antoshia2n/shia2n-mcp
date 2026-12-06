/**
 * 思考整理くんの「図」（流れ図と付箋）の決まり。2026-12-04 開発部（Whimsical 解約のため・Naoki OK 20:51）。
 *
 * 置き場：マップの中心の枝（nodes[root]）の dg。データベースの列は足していない
 *   （保存・版 rev・元に戻す・写しの仕組みを、枝と同じまま使うため）。
 * 形（画面の src/lib/diagram-data.js の normDiagram と同じ決まり）：
 *   { v: 1, dir: "TB"|"LR", items: [{ id, k, t, c?, dash?, g?, w?, ed?, t0? }], edges: [{ id, a, b, t?, c?, dash?, ed?, t0? }], pos: { id: [x, y] } }
 *   k：rect 四角・diamond ひし形・pill 丸・cyl 筒・note 付箋・text 文字・group 囲み
 *   g：入っている囲みの id（囲みの入れ子は無し）
 *   pos：Naoki が画面で動かした場所（左上）。無い物は画面が自動で並べる
 *   ed / t0：Naoki が画面で字を直した印と、直す前に Claude が書いていた字
 *   矢印の by:"n" ＝ Naoki が画面で引いた矢印（2026-12-06 便 3C）。行を省いても両端があれば残す。消すのは「削除: a -> b」
 *   k:"ink" ＝ 手書き（2026-12-06 便 3B）。img:{ path, w, h }（地は透明の画像）・w は図の上での幅 60〜900。画面でしか作れない（Claude は動かす・つなぐ・幅・囲みだけ）
 *   by："n" ＝ Naoki が画面で足した物（2026-12-06 便 3A）。Claude が書き直すときに行を省いても消さない。消すのは「削除: id」と書いたときだけ
 *   矢印の a / b：物の id か、マップの枝を指す「n:枝の id」（2026-12-04 便 2・マップと図の共存。枝どうしは持たない＝マップの線がある）
 *     書き方では「枝:枝の id」（mindmap__get_map の {id}）。画面では図がマップの右に並び、枝と物を矢印でつなぐ
 *
 * Claude は文章（下の「図の書き方」）で書く。書き直しのとき、
 *   ・Naoki が動かした場所は、同じ id の物には残す
 *   ・Naoki が直した字は、Claude が同じ物の字を前と同じまま渡したとき（前の Claude の字か、get_diagram が返した Naoki の字のまま）は残す（Claude が字を変えたときは Claude の字にする）
 */

export const DG_KINDS = ["rect", "diamond", "pill", "cyl", "note", "text", "group", "ink"] as const;
const IMGP = /^[\w\-./]+$/;
export const DG_COLORS = ["blue", "mint", "yellow", "orange", "pink", "red", "purple", "gray"] as const;
export type DgKind = (typeof DG_KINDS)[number];
export type DgColor = (typeof DG_COLORS)[number];
export type DgImg = { path: string; w: number; h: number };
export type DgItem = { id: string; k: DgKind; t: string; c?: DgColor; dash?: true; g?: string; w?: number; ed?: true; t0?: string; by?: "n"; img?: DgImg };
export type DgEdge = { id: string; a: string; b: string; t?: string; c?: DgColor; dash?: true; ed?: true; t0?: string; by?: "n" };
export type Diagram = { v: 1; dir: "TB" | "LR"; items: DgItem[]; edges: DgEdge[]; pos: Record<string, [number, number]> };

const IDR = /^[\w-]{1,40}$/;
const NREF = /^n:([\w-]{1,40})$/;
/** 矢印の端が枝を指していれば、その枝の id（物を指していれば null）。画面の lib/diagram-data.js の nodeRef と同じ */
export const nodeRef = (end: unknown): string | null => { const m = typeof end === "string" ? NREF.exec(end) : null; return m ? m[1] : null; };
const MAX_ITEMS = 300, MAX_EDGES = 600;
const str = (v: unknown, m: number) => (typeof v === "string" ? v.slice(0, m) : "");

/** 形を確かめて、決まった形だけを残す。物が 1 つも無ければ undefined */
export function normDiagram(d: any): Diagram | undefined {
  if (!d || typeof d !== "object") return undefined;
  const items: DgItem[] = []; const seen = new Set<string>();
  for (const it of Array.isArray(d.items) ? d.items.slice(0, MAX_ITEMS) : []) {
    if (!it || typeof it.id !== "string" || !IDR.test(it.id) || seen.has(it.id) || !(DG_KINDS as readonly string[]).includes(it.k)) continue;
    const o: DgItem = { id: it.id, k: it.k, t: str(it.t, 1000) };
    if ((DG_COLORS as readonly string[]).includes(it.c)) o.c = it.c;
    if (it.dash === true) o.dash = true;
    if (typeof it.g === "string" && IDR.test(it.g)) o.g = it.g;
    if (it.k === "ink") {
      const im = it.img; if (!im || typeof im.path !== "string" || !IMGP.test(im.path) || im.path.includes("..")) continue;
      const iw = Math.round(Number(im.w)), ih = Math.round(Number(im.h));
      o.img = { path: im.path, w: Number.isFinite(iw) && iw > 0 ? iw : 400, h: Number.isFinite(ih) && ih > 0 ? ih : 300 };
    }
    if (it.w != null) { const w = Math.round(Number(it.w)), lo = it.k === "ink" ? 60 : 100, hi = it.k === "ink" ? 900 : 480; if (Number.isFinite(w) && w >= lo && w <= hi) o.w = w; }
    if (it.ed === true) { o.ed = true; o.t0 = str(it.t0, 1000); }
    if (it.by === "n") o.by = "n";
    seen.add(it.id); items.push(o);
  }
  const groups = new Set(items.filter((i) => i.k === "group").map((i) => i.id));
  for (const i of items) if (i.g && (i.k === "group" || !groups.has(i.g))) delete i.g;
  const edges: DgEdge[] = []; const eseen = new Set<string>();
  for (const e of Array.isArray(d.edges) ? d.edges.slice(0, MAX_EDGES) : []) {
    if (!e || e.a === e.b) continue;
    const na = nodeRef(e.a), nb = nodeRef(e.b);
    if ((!na && !seen.has(e.a)) || (!nb && !seen.has(e.b)) || (na && nb)) continue;
    let id = typeof e.id === "string" && IDR.test(e.id) && !eseen.has(e.id) ? e.id : edgeId(e.a, e.b, eseen);
    const o: DgEdge = { id, a: e.a, b: e.b };
    const t = str(e.t, 200); if (t) o.t = t;
    if ((DG_COLORS as readonly string[]).includes(e.c)) o.c = e.c;
    if (e.dash === true) o.dash = true;
    if (e.ed === true) { o.ed = true; o.t0 = str(e.t0, 200); }
    if (e.by === "n") o.by = "n";
    eseen.add(id); edges.push(o);
  }
  const pos: Record<string, [number, number]> = {};
  if (d.pos && typeof d.pos === "object") for (const k of Object.keys(d.pos)) {
    const p = d.pos[k]; if (!seen.has(k) || !Array.isArray(p)) continue;
    const x = Math.round(Number(p[0])), y = Math.round(Number(p[1]));
    if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) < 1e6 && Math.abs(y) < 1e6) pos[k] = [x, y];
  }
  if (!items.length) return undefined;
  return { v: 1, dir: d.dir === "LR" ? "LR" : "TB", items, edges, pos };
}

/** 矢印の印（元と先から作る。同じ組が 2 本あれば ~2・~3） */
function edgeId(a: string, b: string, used: Set<string>): string {
  const base = `${a}-${b}`.replace(/:/g, "_").slice(0, 36); let id = base, n = 2;
  while (used.has(id)) id = `${base}~${n++}`;
  return id;
}

/** 探すための字（物の字と矢印の字） */
export const diagramText = (d: Diagram | undefined) =>
  d ? [...d.items.map((i) => i.t), ...d.edges.map((e) => e.t || "")].filter(Boolean).join("\n") : "";

/* ───────────── 図の書き方（文章 ⇄ 形） ───────────── */

const KIND_WORDS: Record<string, DgKind> = {
  四角: "rect", 箱: "rect", rect: "rect", box: "rect",
  ひし形: "diamond", 判断: "diamond", diamond: "diamond",
  丸: "pill", 端: "pill", 始まり: "pill", pill: "pill",
  筒: "cyl", 台帳: "cyl", cyl: "cyl", cylinder: "cyl",
  付箋: "note", note: "note", sticky: "note",
  文字: "text", text: "text",
  囲み: "group", group: "group",
  手書き: "ink", ink: "ink",
};
const KIND_NAME: Record<DgKind, string> = { rect: "四角", diamond: "ひし形", pill: "丸", cyl: "筒", note: "付箋", text: "文字", group: "囲み", ink: "手書き" };
const COLOR_WORDS: Record<string, DgColor> = {
  青: "blue", blue: "blue", 緑: "mint", mint: "mint", green: "mint", 黄: "yellow", yellow: "yellow",
  橙: "orange", オレンジ: "orange", orange: "orange", 桃: "pink", ピンク: "pink", pink: "pink",
  赤: "red", red: "red", 紫: "purple", purple: "purple", 灰: "gray", グレー: "gray", gray: "gray", grey: "gray",
};
const COLOR_NAME: Record<DgColor, string> = { blue: "青", mint: "緑", yellow: "黄", orange: "橙", pink: "桃", red: "赤", purple: "紫", gray: "灰" };

/** 図の書き方の説明（道具の説明にそのまま入れる） */
export const DIAGRAM_SYNTAX = [
  "1 行に 1 つ。",
  "向き：「向き: 下」（上から下・既定）か「向き: 右」（左から右）。",
  "物：「種類 id [色] [点線] [in:囲みid] [幅:300]: 字」。種類は 四角・ひし形（判断）・丸（始まりと終わり）・筒（台帳）・付箋・文字・囲み。色は 青・緑・黄・橙・桃・赤・紫・灰。id は英数字と _ - の 40 字まで。字の中の改行は \\n（1 行目は太字の見出しになる）。",
  "囲み：「囲み prep 青: 準備：ここで決めきる」を先に書き、中に入れる物に in:prep を付ける。囲みの入れ子は無し。矢印は囲みにはつながない。",
  "付箋：矢印のつながっていない付箋は、図の右にまとめて並ぶ。",
  "矢印：「a -> b」、点線は「a --> b」。字は「a -> b: OK」、色は「a --> b 赤: 直す」。",
  "枝とつなぐ：矢印の端に「枝:枝の id」（mindmap__get_map の各行の末尾の {id}）を書くと、マップの枝と図の物を矢印でつなげる。例「枝:nab12cd34 -> s1: ここを図にした」。枝どうしの矢印は書かない（マップの線がある）。たたんで見えない枝への矢印は画面に出ない。",
  "手書き：Naoki が画面で書いた手書きは「手書き id [in:囲みid] [幅:300]: 手書き」の行で出る（画像は mindmap__get_diagram の 手書きの画像 の住所で開いて読める）。Claude は手書きを作れないが、行を残して幅・囲みを変え、矢印でつなげる（「a -> 手書きのid」）。",
  "Naoki が画面で足した物（mindmap__get_diagram の Naokiが足した物）は、書き直すときに行を省いても消えない（場所も残る）。消すときは「削除: id」（いくつかは「削除: a, b」）と書く。Naoki が画面で引いた矢印（Naokiが引いた矢印）も、両端があれば行を省いても残る。消すときは「削除: a -> b」。",
  "# か // で始まる行は読まない。",
].join("\n");

export type InkMod = { w?: number; g?: string };
export type ParseResult = { ok: true; diagram: Diagram; warnings: string[]; del: string[]; inkMods: Record<string, InkMod>; inkEdges: any[] } | { ok: false; message: string };

/** 図の書き方の文章を読む（JSON の形 { items, edges, ... } もそのまま受ける） */
export function parseDiagram(src: string): ParseResult {
  const text = String(src || "").trim();
  if (!text) return { ok: false, message: "図が空です" };
  if (text.startsWith("{")) {
    let j: any; try { j = JSON.parse(text); } catch (e) { return { ok: false, message: `JSON として読めませんでした：${String(e)}` }; }
    const d = normDiagram(j); return d ? { ok: true, diagram: d, warnings: [], del: [], inkMods: {}, inkEdges: [] } : { ok: false, message: "物が 1 つもありません" };
  }
  const warnings: string[] = [];
  const items: DgItem[] = []; const edges: any[] = []; let dir: "TB" | "LR" = "TB";
  const ids = new Set<string>(); const del: string[] = [];
  const inkMods: Record<string, InkMod> = {}; const inkIds = new Set<string>();
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim(); const no = i + 1;
    if (!line || line.startsWith("#") || line.startsWith("//")) return;
    const dm = line.match(/^(?:向き|dir)\s*[:：]\s*(.+)$/i);
    if (dm) { const v = dm[1].trim(); dir = /^(右|横|LR|right)/i.test(v) ? "LR" : "TB"; return; }
    // 削除：id[, id]（Naoki が足した物を消すとき）
    const xm = line.match(/^(?:削除|delete)\s*[:：]\s*(.+)$/i);
    if (xm) {
      /* 矢印は「a -> b」で指す（Naoki が引いた矢印を消すとき） */
      const body = xm[1].replace(/((?:枝[:：]|n:)?[\w-]{1,40})\s*(?:-->|->|→)\s*((?:枝[:：]|n:)?[\w-]{1,40})/g, (_m, a, b) => `${a.replace(/^(?:枝[:：]|n:)/, "n:")}->${b.replace(/^(?:枝[:：]|n:)/, "n:")}`);
      for (const x of body.split(/[,、\s]+/).filter(Boolean)) { if (/^[\w-]{1,40}$/.test(x) || /^(?:n:)?[\w-]{1,40}->(?:n:)?[\w-]{1,40}$/.test(x)) del.push(x); else warnings.push(`${no} 行目：「${x}」は id の形ではないので飛ばしました`); }
      return;
    }
    // 矢印：a -> b [色]: 字
    const em = line.match(/^((?:枝[:：]|n:)?[\w-]{1,40})\s*(-->|->|→|⇢)\s*((?:枝[:：]|n:)?[\w-]{1,40})((?:\s+[^:：\s]+)*)\s*(?:[:：]\s*(.*))?$/);
    if (em) {
      const end = (x: string) => x.replace(/^(?:枝[:：]|n:)/, "n:");
      const e: any = { a: end(em[1]), b: end(em[3]) };
      if (em[2] === "-->" || em[2] === "⇢") e.dash = true;
      for (const tok of (em[4] || "").trim().split(/\s+/).filter(Boolean)) {
        if (COLOR_WORDS[tok]) e.c = COLOR_WORDS[tok]; else if (tok === "点線") e.dash = true; else warnings.push(`${no} 行目：「${tok}」は読めないので飛ばしました`);
      }
      if (em[5]) e.t = unesc(em[5].trim());
      edges.push(e); return;
    }
    // 物：種類 id [色] [点線] [in:g] [幅:n]: 字
    const im = line.match(/^(\S+)\s+([\w-]{1,40})((?:\s+(?:in[:：][\w-]+|\[[\w-]+\]|(?:幅|w)[:：]\d+|[^:：\s]+))*)\s*[:：]\s?(.*)$/);
    if (im && KIND_WORDS[im[1]] === "ink") {
      /* 手書きは画面でしか作れない。行は「今ある手書きの幅・囲みを変える」として読む（無い手書きは合わせるときに知らせる） */
      const mod: InkMod = {};
      for (const tok of (im[3] || "").trim().split(/\s+/).filter(Boolean)) {
        const g = tok.match(/^(?:in[:：]|\[)([\w-]{1,40})\]?$/), w = tok.match(/^(?:幅|w)[:：](\d{2,3})$/);
        if (g) mod.g = g[1]; else if (w) mod.w = Number(w[1]); else warnings.push(`${no} 行目：手書きの「${tok}」は読めないので飛ばしました（手書きに付けられるのは in: と 幅: だけ）`);
      }
      inkIds.add(im[2]); inkMods[im[2]] = mod; return;
    }
    if (im && KIND_WORDS[im[1]]) {
      const it: any = { id: im[2], k: KIND_WORDS[im[1]], t: unesc(im[4].trim()) };
      for (const tok of (im[3] || "").trim().split(/\s+/).filter(Boolean)) {
        const g = tok.match(/^(?:in[:：]|\[)([\w-]{1,40})\]?$/);
        const w = tok.match(/^(?:幅|w)[:：](\d{2,3})$/);
        if (COLOR_WORDS[tok]) it.c = COLOR_WORDS[tok];
        else if (tok === "点線") it.dash = true;
        else if (g) it.g = g[1];
        else if (w) it.w = Number(w[1]);
        else warnings.push(`${no} 行目：「${tok}」は読めないので飛ばしました`);
      }
      if (ids.has(it.id)) { warnings.push(`${no} 行目：id「${it.id}」が 2 回出たので、2 回目を飛ばしました`); return; }
      ids.add(it.id); items.push(it); return;
    }
    warnings.push(`${no} 行目：読めませんでした（${line.slice(0, 40)}）`);
  });
  /* 手書きにつなぐ矢印は、合わせるときに今ある手書きを見て足す */
  const inkEdges = edges.filter((e) => inkIds.has(e.a) || inkIds.has(e.b));
  for (let i = edges.length - 1; i >= 0; i--) if (inkIds.has(edges[i].a) || inkIds.has(edges[i].b)) edges.splice(i, 1);
  for (const e of edges) for (const end of [e.a, e.b]) if (!nodeRef(end) && !ids.has(end)) warnings.push(`矢印 ${e.a} → ${e.b}：「${end}」という物がありません（この矢印は飛ばしました）`);
  for (const e of edges) if (nodeRef(e.a) && nodeRef(e.b)) warnings.push(`矢印 ${e.a} → ${e.b}：枝どうしの矢印は書けません（マップの線があります。この矢印は飛ばしました）`);
  for (const it of items) if (it.g && !items.some((x) => x.id === it.g && x.k === "group")) warnings.push(`「${it.id}」の in:${it.g}：その囲みがありません（囲みの外に置きました）`);
  const groupIds = new Set(items.filter((x) => x.k === "group").map((x) => x.id));
  for (const e of edges) if (groupIds.has(e.a) || groupIds.has(e.b)) warnings.push(`矢印 ${e.a} → ${e.b}：囲みにつながる矢印は描かれません。中の物へつないでください`);
  const d = normDiagram({ dir, items, edges: edges.filter((e) => !groupIds.has(e.a) && !groupIds.has(e.b)) });
  if (!d) {
    /* 物は書かず「削除:」だけの書き直し（Naoki の物を消すだけ）は、空の図として受けて合わせるときに消す */
    if ((del.length || inkIds.size) && !items.length) return { ok: true, diagram: { v: 1, dir, items: [], edges: [], pos: {} }, warnings, del, inkMods, inkEdges };
    return { ok: false, message: "物が 1 つもありません（「四角 a: 字」の形で書いてください）" };
  }
  if (items.length > MAX_ITEMS) warnings.push(`物は ${MAX_ITEMS} までです（残りは飛ばしました）`);
  return { ok: true, diagram: d, warnings, del, inkMods, inkEdges };
}
const unesc = (s: string) => s.replace(/\\n/g, "\n");
const esc = (s: string) => s.replace(/\r?\n/g, "\\n");

/** 形を図の書き方の文章にする（読む道具が返す。直してそのまま書き戻せる） */
export function diagramToText(d: Diagram): string {
  const out: string[] = [`向き: ${d.dir === "LR" ? "右" : "下"}`];
  const mine = d.items.filter((i) => i.by === "n").map((i) => i.id);
  const endT0 = (x: string) => { const n = nodeRef(x); return n ? `枝:${n}` : x; };
  const myE = d.edges.filter((e) => e.by === "n").map((e) => `${endT0(e.a)} -> ${endT0(e.b)}`);
  if (myE.length) out.unshift(`# Naoki が画面で引いた矢印：${myE.join(", ")}（行を省いても消えません。消すときは「削除: a -> b」）`);
  if (mine.length) out.unshift(`# Naoki が画面で足した物：${mine.join(", ")}（行を省いても消えません。消すときは「削除: id」）`);
  const opt = (x: { c?: DgColor; dash?: true }) => [x.c ? COLOR_NAME[x.c] : "", x.dash ? "点線" : ""].filter(Boolean);
  const line = (i: DgItem) => i.k === "ink"
    ? [KIND_NAME.ink, i.id, i.g ? `in:${i.g}` : "", i.w ? `幅:${i.w}` : ""].filter(Boolean).join(" ") + ": 手書き"
    : [KIND_NAME[i.k], i.id, ...opt(i), i.g ? `in:${i.g}` : "", i.w ? `幅:${i.w}` : ""].filter(Boolean).join(" ") + `: ${esc(i.t)}`;
  for (const g of d.items.filter((i) => i.k === "group")) out.push(line(g));
  for (const i of d.items.filter((i) => i.k !== "group")) out.push(line(i));
  const endT = (x: string) => { const n = nodeRef(x); return n ? `枝:${n}` : x; };
  for (const e of d.edges) out.push(`${endT(e.a)} ${e.dash ? "-->" : "->"} ${endT(e.b)}${e.c ? " " + COLOR_NAME[e.c] : ""}${e.t ? `: ${esc(e.t)}` : ""}`);
  return out.join("\n");
}

/**
 * 書き直すときに前の図と合わせる。
 *   ・Naoki が動かした場所（pos）は、新しい図にも同じ id があれば残す（keepPositions が false なら捨てる）
 *   ・Naoki が直した字（ed）は、Claude が前と同じ字（t0）を渡したときは Naoki の字を残す
 */
export function mergeDiagram(prev: Diagram | undefined, next: Diagram, keepPositions = true, del: string[] = [], ink: { mods?: Record<string, InkMod>; edges?: any[] } = {}): { diagram: Diagram; kept: string[]; overwritten: string[]; keptMine: string[]; deleted: string[]; inkWarnings: string[] } {
  const kept: string[] = [], overwritten: string[] = [], keptMine: string[] = [], deleted: string[] = [], inkWarnings: string[] = [];
  const d: Diagram = JSON.parse(JSON.stringify(next));
  const goneE = new Set(del.filter((x) => x.includes("->")));
  const gone = new Set(del.filter((x) => !x.includes("->")));
  const ek = (e: { a: string; b: string }) => `${e.a}->${e.b}`;
  const dropGone = () => {
    if (goneE.size) { for (const e of d.edges) if (goneE.has(ek(e))) deleted.push(ek(e)); d.edges = d.edges.filter((e) => !goneE.has(ek(e))); }
    if (!gone.size) return;
    for (const i of d.items) if (gone.has(i.id)) deleted.push(i.id);
    d.items = d.items.filter((i) => !gone.has(i.id));
    for (const i of d.items) if (i.g && gone.has(i.g)) delete i.g;
    d.edges = d.edges.filter((e) => !gone.has(e.a) && !gone.has(e.b));
    for (const k of Object.keys(d.pos)) if (gone.has(k)) delete d.pos[k];
  };
  if (!prev) { for (const id of Object.keys(ink.mods || {})) inkWarnings.push(`手書き「${id}」はこの図にありません（手書きは画面でしか作れません）`); dropGone(); return { diagram: d, kept, overwritten, keptMine, deleted, inkWarnings }; }
  /* Naoki が画面で足した物（by:"n"）：行が無くても消さない（「削除:」に書いた物だけ消す）。同じ id の行があれば印を引き継ぐ */
  const nextIds = new Set(d.items.map((i) => i.id));
  for (const o of prev.items) {
    if (o.by !== "n") continue;
    const same = d.items.find((i) => i.id === o.id);
    if (same) { same.by = "n"; continue; }
    if (gone.has(o.id)) { deleted.push(o.id); continue; }
    const c: DgItem = JSON.parse(JSON.stringify(o));
    if (c.g && !d.items.some((i) => i.id === c.g && i.k === "group")) delete c.g;
    d.items.push(c); nextIds.add(c.id); keptMine.push(o.id);
    if (prev.pos && prev.pos[o.id]) d.pos[o.id] = prev.pos[o.id];
  }
  /* 残した Naoki の物につながっていた矢印も残す（相手が今の図にあるときだけ） */
  if (keptMine.length) {
    const km = new Set(keptMine), have = new Set(d.edges.map((e) => e.id));
    const ok = (end: string) => !!nodeRef(end) || nextIds.has(end);
    for (const e of prev.edges) if ((km.has(e.a) || km.has(e.b)) && !have.has(e.id) && ok(e.a) && ok(e.b)) d.edges.push(JSON.parse(JSON.stringify(e)));
  }
  /* Naoki が画面で引いた矢印（by:"n"）：同じ向きの矢印が新しい図にあれば印を引き継ぎ、無ければ両端があるときだけ残す */
  {
    const okEnd = (end: string) => !!nodeRef(end) || nextIds.has(end);
    const used = new Set(d.edges.map((e) => e.id));
    for (const o of prev.edges) {
      if (o.by !== "n") continue;
      const same = d.edges.find((e) => e.a === o.a && e.b === o.b);
      if (same) { same.by = "n"; continue; }
      if (goneE.has(ek(o))) { deleted.push(ek(o)); continue; }
      if (!okEnd(o.a) || !okEnd(o.b)) continue;
      const c: DgEdge = JSON.parse(JSON.stringify(o)); if (used.has(c.id)) c.id = edgeId(c.a, c.b, used);
      used.add(c.id); d.edges.push(c); keptMine.push(ek(o));
    }
  }
  /* 手書きの行：今ある手書きの幅・囲みを変える／手書きにつなぐ矢印を足す */
  for (const [id, m] of Object.entries(ink.mods || {})) {
    const it = d.items.find((i) => i.id === id && i.k === "ink");
    if (!it) { if (!gone.has(id)) inkWarnings.push(`手書き「${id}」はこの図にありません（手書きは画面でしか作れません。この行は飛ばしました）`); continue; }
    if (m.w != null) { if (m.w >= 60 && m.w <= 900) it.w = m.w; else inkWarnings.push(`手書き「${id}」の幅は 60〜900 です`); }
    if (m.g) { if (d.items.some((i) => i.id === m.g && i.k === "group")) it.g = m.g; else inkWarnings.push(`手書き「${id}」の in:${m.g}：その囲みがありません`); } else delete it.g;
  }
  if (ink.edges && ink.edges.length) {
    const has = (end: string) => !!nodeRef(end) || d.items.some((i) => i.id === end && i.k !== "group");
    const used = new Set(d.edges.map((e) => e.id));
    for (const e of ink.edges) {
      if (!has(e.a) || !has(e.b)) { inkWarnings.push(`矢印 ${e.a} → ${e.b}：つなぐ先がありません（この矢印は飛ばしました）`); continue; }
      if (d.edges.some((x) => x.a === e.a && x.b === e.b)) continue;
      const o: DgEdge = { id: edgeId(e.a, e.b, used), a: e.a, b: e.b }; used.add(o.id);
      if (e.t) o.t = String(e.t).slice(0, 200); if (e.c) o.c = e.c; if (e.dash) o.dash = true;
      d.edges.push(o);
    }
  }
  dropGone();
  const pi = new Map(prev.items.map((i) => [i.id, i])); const pe = new Map(prev.edges.map((e) => [e.id, e]));
  for (const i of d.items) {
    const o = pi.get(i.id); if (!o || !o.ed) continue;
    /* 前と同じ Claude の字（t0）か、get_diagram が返した Naoki の字そのまま（t）なら、Naoki の字と直した印を残す */
    if (i.t === (o.t0 ?? "") || i.t === o.t) { i.t = o.t; i.ed = true; i.t0 = o.t0 ?? ""; kept.push(i.id); } else overwritten.push(i.id);
  }
  for (const e of d.edges) {
    const o = pe.get(e.id); if (!o || !o.ed) continue;
    if ((e.t ?? "") === (o.t0 ?? "") || (e.t ?? "") === (o.t ?? "")) { if (o.t) e.t = o.t; else delete e.t; e.ed = true; e.t0 = o.t0 ?? ""; kept.push(e.id); } else overwritten.push(e.id);
  }
  if (keepPositions) { const ids = new Set(d.items.map((i) => i.id)); for (const k of Object.keys(prev.pos || {})) if (ids.has(k)) d.pos[k] = prev.pos[k]; }
  return { diagram: d, kept, overwritten, keptMine, deleted, inkWarnings };
}

/** 枝につなぐ矢印のうち、マップに無い枝を指すものを外す（書くときに確かめる）。外した矢印の知らせを返す */
export function dropMissingBranches(d: Diagram, hasNode: (id: string) => boolean): string[] {
  const out: string[] = [];
  d.edges = d.edges.filter((e) => {
    for (const end of [e.a, e.b]) { const n = nodeRef(end); if (n && !hasNode(n)) { out.push(`矢印 ${e.a} → ${e.b}：枝「${n}」がこのマップにありません（この矢印は飛ばしました。枝の id は mindmap__get_map の {id}）`); return false; } }
    return true;
  });
  return out;
}
