/**
 * shia2n-mcp / src/slide-spec.ts / 新設（2026-12-01 開発部・スライド制作の便① v1.154.0）
 *
 * 思考整理くんの「1 枚の指定」（Naoki がマップの枝に付ける印）を読む部分。表には触らない。
 * 依頼書：統括 2026-12-01 12:19「思考整理くんで『1枚の指定』をする」・作る前の 1 枚とデモ5に Naoki OK（13:30）
 *
 * 枝の slide（画面 antoshia2n/mindmap の src/engine.js と同じ形・v:2）
 *   { v:2, role, fig?, sub?, bar?, say?, mats?: [{ k, t, id?, url?, img? }] }
 *     role … 役割（ROLES2 の 7 つ）。印の付いた枝 1 本＝スライド 1 枚。番号はマップの上から下の順
 *     fig  … 図の型（本題のときだけ。FIGS の名前か、構図の棚の名前）。空なら AI が選ぶ
 *     sub  … 数字のグラフの比べ方（Zelazny の 5 つ）
 *     bar  … 章の表紙で「この章の本題に進み具合の帯」
 *     say  … その 1 枚への AI の指示
 *     mats … 素材。k は swipe（お手本くん）・result（マーケくんの実績）・media（マーケくんのメディア）・post（コンテンツくんのポスト）・
 *            slide（過去のスライドの 1 枚）・map（思考整理くんの枝の画像）・drive（Google ドライブ）・research（外部をリサーチ）
 *   古い形 { type, ref, design }（便 12・2026-10-20）は読むときに新しい形へ直す（type → role と fig、ref と design → say）
 * 中心の枝の deck = { tone?（トーンの棚の id）, tone_ref?（お手本くんの素材もデザインの参考にする）}
 */
import type { MNodes } from "./mindmap-core.js";

export const ROLES2 = ["表紙", "開始前の画面", "目次", "章の表紙", "本題", "まとめ", "次回の告知"] as const;
export type Role2 = (typeof ROLES2)[number];

/** 図の型 17（何を見せたいか 6 つに分ける）。新＝Naoki の過去の資料に見本が無い型（トーンの決まりから描く） */
export const FIG_GROUPS: { group: string; figs: { name: string; isNew?: boolean; how: string }[] }[] = [
  { group: "並べる", figs: [
    { name: "並列", how: "同じ重さの要素を横か縦に同じ大きさで並べる（3〜5 個）" },
    { name: "表", how: "行と列で比べる。見出しの列と行を決め、言葉は短く" },
    { name: "放射", isNew: true, how: "中心の概念から周りへ要素を広げる（4〜6 個）" }] },
  { group: "比べる", figs: [
    { name: "対比", how: "左右（前と後・NG と OK）を同じ軸で並べ、差を強調する" },
    { name: "2軸", isNew: true, how: "縦横 2 本の軸で 4 つに分け、位置で違いを見せる" },
    { name: "重なり", isNew: true, how: "2〜3 個の円の重なり（ベン図）で、共通と掛け合わせを見せる" }] },
  { group: "順を追う", figs: [
    { name: "流れ", how: "工程を矢印でつなぐ（左→右か上→下）" },
    { name: "循環", how: "ぐるりと回る輪で、繰り返す工程を見せる" },
    { name: "段", how: "階段かピラミッドで、段階や積み上げを見せる" }] },
  { group: "分ける", figs: [
    { name: "階層", isNew: true, how: "上から下へのツリーで、分解や構造を見せる" },
    { name: "掛け算・方程式", how: "要素を × ＋ ＝ でつなぎ、公式として見せる" }] },
  { group: "数字で", figs: [
    { name: "数字のグラフ", how: "Zelazny の 5 つの比べ方（構成比・項目・時系列・度数分布・相関）から 1 つ選んだグラフ" },
    { name: "大きな数字", how: "1〜2 個の数字を大きく。何の数字かを小さく添える" }] },
  { group: "実物で", figs: [
    { name: "実例", how: "スクショなどの実物に枠と引き出し線で注釈を付ける（実物は描き直さない）" },
    { name: "実演", how: "画面共有の枠。何を見せるかを枠の外に 1 行" },
    { name: "ワーク", how: "記入例と、書く欄。書く時間の目安" },
    { name: "一言", how: "言い切りの一言を大きく。図は置かない" }] },
];
export const FIG_NAMES = FIG_GROUPS.flatMap(g => g.figs.map(f => f.name));
export const GRAPH_SUB = ["構成比", "項目", "時系列", "度数分布", "相関"] as const;
export const MAT_KINDS = ["swipe", "result", "media", "post", "slide", "map", "drive", "research"] as const;
export type MatKind = (typeof MAT_KINDS)[number];
export const MAT_LABEL: Record<MatKind, string> = {
  swipe: "お手本くん", result: "マーケくんの実績", media: "マーケくんのメディア", post: "コンテンツくんのポスト",
  slide: "過去のスライド", map: "思考整理くん", drive: "Google ドライブ", research: "外部をリサーチ",
};
export type Mat = { k: MatKind; t: string; id?: string; url?: string; img?: string };
export type Spec = { role: Role2; fig?: string; sub?: string; bar?: boolean; say?: string; mats: Mat[] };

const OLD_TYPE: Record<string, Partial<Spec>> = {
  "表紙": { role: "表紙" }, "問いかけ": { role: "本題", fig: "一言" }, "章の扉": { role: "章の表紙" },
  "比較": { role: "本題", fig: "対比" }, "並び": { role: "本題", fig: "並列" }, "実演": { role: "本題", fig: "実演" }, "まとめ": { role: "まとめ" },
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** 枝の slide を新しい形にする。印が無い（空・形が変）なら null */
export function normSpec(raw: unknown): Spec | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (s.v === 2) {
    const role = (ROLES2 as readonly string[]).includes(s.role as string) ? (s.role as Role2) : "本題";
    const mats = (Array.isArray(s.mats) ? s.mats : []).flatMap((m): Mat[] => {
      if (!m || typeof m !== "object") return [];
      const o = m as Record<string, unknown>;
      if (!(MAT_KINDS as readonly string[]).includes(o.k as string)) return [];
      const t = str(o.t, 300); if (!t) return [];
      return [{ k: o.k as MatKind, t, ...(str(o.id, 100) ? { id: str(o.id, 100) } : {}), ...(/^https:\/\//.test(str(o.url, 1000)) ? { url: str(o.url, 1000) } : {}), ...(/^https:\/\//.test(str(o.img, 1000)) ? { img: str(o.img, 1000) } : {}) }];
    }).slice(0, 8);
    const fig = role === "本題" ? str(s.fig, 40) : "";
    return { role, ...(fig ? { fig } : {}), ...(fig === "数字のグラフ" && (GRAPH_SUB as readonly string[]).includes(s.sub as string) ? { sub: s.sub as string } : {}),
      ...(role === "章の表紙" && s.bar === true ? { bar: true } : {}), ...(str(s.say, 2000) ? { say: str(s.say, 2000) } : {}), mats };
  }
  // 古い形（便 12）
  const type = str(s.type, 20), ref = str(s.ref, 2000), design = str(s.design, 2000);
  if (!type && !ref && !design) return null;
  const base = OLD_TYPE[type] || { role: "本題" as Role2 };
  const say = [ref && `参考：${ref}`, design && `デザイン：${design}`].filter(Boolean).join("\n");
  return { role: base.role as Role2, ...(base.fig ? { fig: base.fig } : {}), ...(say ? { say } : {}), mats: [] };
}

/** 1 枚の指定の短い名前（本題なら図の型・無ければ「おまかせ」） */
export const specLabel = (s: Spec) => (s.role === "本題" ? `本題・${s.fig ? (s.fig === "数字のグラフ" && s.sub ? `${s.sub}のグラフ` : s.fig) : "おまかせ"}` : s.role);

export type Pin = { no: number; node_id: string; 枝: string; 役割: Role2; 図の型?: string; 比べ方?: string; 進み具合の帯?: true; 指示?: string; 素材: { 種類: string; 名前: string; id?: string; 住所?: string; 画像?: string }[]; 古い形?: true };

/** 印の付いた枝を、マップの上から下の順に並べる（＝スライドの番号） */
export function pinsOf(root: string, nodes: MNodes): Pin[] {
  const out: Pin[] = [];
  const walk = (id: string, guard: number) => {
    const n = nodes[id]; if (!n || guard > 400) return;
    const s = normSpec((n as { slide?: unknown }).slide);
    if (s) out.push({ no: out.length + 1, node_id: id, 枝: (n.text || "（名前なし）").trim(), 役割: s.role, ...(s.fig ? { 図の型: s.fig } : {}), ...(s.sub ? { 比べ方: s.sub } : {}),
      ...(s.bar ? { 進み具合の帯: true as const } : {}), ...(s.say ? { 指示: s.say } : {}),
      素材: s.mats.map(m => ({ 種類: MAT_LABEL[m.k], 名前: m.t, ...(m.id ? { id: m.id } : {}), ...(m.url ? { 住所: m.url } : {}), ...(m.img ? { 画像: m.img } : {}) })),
      ...((n as { slide?: { v?: unknown } }).slide?.v === 2 ? {} : { 古い形: true as const }) });
    for (const c of n.children || []) walk(c, guard + 1);
  };
  walk(root, 0);
  return out;
}

/** 中心の枝の deck（トーン） */
export function deckOf(root: string, nodes: MNodes): { tone?: string; tone_ref?: boolean } {
  const d = (nodes[root] as { deck?: unknown } | undefined)?.deck;
  if (!d || typeof d !== "object") return {};
  const o = d as Record<string, unknown>;
  return { ...(str(o.tone, 60) ? { tone: str(o.tone, 60) } : {}), ...(o.tone_ref === true ? { tone_ref: true } : {}) };
}

/** 箇条書きの行の下に出す 1 行（get_map） */
export function specLine(no: number, s: Spec): string {
  const mats = s.mats.length ? `素材 ${s.mats.map(m => `${MAT_LABEL[m.k]}「${m.t.slice(0, 40)}」`).join("・")}` : "";
  return [`${no}枚目`, specLabel(s), s.bar ? "進み具合の帯" : "", s.say ? `指示 ${s.say.replace(/\s*\n\s*/g, " / ").slice(0, 600)}` : "", mats].filter(Boolean).join(" ／ ");
}

/** 台本の役割が印の役割に合っているか（古い名前の 章・図解・実績 も受ける） */
const ROLE_OK: Record<string, string[]> = { "章の表紙": ["章の表紙", "章"], "本題": ["本題", "図解", "実績"] };
export const roleMatches = (pin: Role2, plan: string) => (ROLE_OK[pin] || [pin]).includes(plan);

/**
 * 台本が印のとおりかを確かめる。印が 0 本なら確かめない（今までどおり AI が区切る）。
 * 古い形（便 12 の種類・参考・デザイン）だけのマップも確かめない（その頃の欄は「この枝の 1 枚の指示」で、区切りの印ではなかったため）
 * 決まり：印の数＝枚数・n 枚目の node_ids の先頭＝n 本目の印の枝・役割が同じ・図の型を決めた印は同じ図の型
 */
export function checkPlanAgainstPins(pins: Pin[], plan: { role: string; fig?: string; node_ids?: string[] }[]): string[] {
  if (!pins.length || pins.every(p => p.古い形)) return [];
  const errs: string[] = [];
  if (pins.length !== plan.length) errs.push(`印は ${pins.length} 本、台本は ${plan.length} 枚です。印 1 本＝1 枚にしてください`);
  pins.forEach((p, i) => {
    const s = plan[i]; if (!s) return;
    if ((s.node_ids || [])[0] !== p.node_id) errs.push(`${p.no}枚目：node_ids の先頭を印の枝「${p.枝.slice(0, 30)}」{${p.node_id}} にしてください`);
    if (!roleMatches(p.役割, s.role)) errs.push(`${p.no}枚目：役割は「${p.役割}」です（台本は「${s.role}」）`);
    if (p.図の型 && s.fig !== p.図の型) errs.push(`${p.no}枚目：図の型は「${p.図の型}」です（台本は「${s.fig || "なし"}」）`);
  });
  return errs.slice(0, 30);
}
