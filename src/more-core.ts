/**
 * shia2n-mcp / src/more-core.ts / 初版 v1.158.0（2026-12-03 開発部・統括の依頼 台帳 #191・Naoki「OK」11:11）
 *
 * 奥の口（more__find・more__call）の計算だけ。道具そのものには触らない。
 * - 一覧に残す道具（FRONT_PREFIXES）：毎日使う役割の道具だけ。ほかは一覧から外し、奥の口から呼ぶ。
 * - 探す（findTools）：言葉・アプリの名前・道具の名前で絞り、当たった分だけ返す（1 回で全部の説明を返さない）。
 */

/** 一覧に残す道具の頭（アプリの名前）。統括・秘書・コンテンツ担当・開発部が毎日使うものだけ。 */
export const FRONT_PREFIXES = ["ai_log", "manager", "haAku", "taskmaster", "content_os", "github", "more"] as const;

export function appOf(name: string): string {
  const i = name.indexOf("__");
  return i > 0 ? name.slice(0, i) : name;
}

export function isFront(name: string): boolean {
  return (FRONT_PREFIXES as readonly string[]).includes(appOf(name));
}

export type ToolInfo = {
  name: string;
  description: string;
  /** 引数の JSON Schema（properties と required だけ見る） */
  schema: { properties?: Record<string, any>; required?: string[] } | null;
};

/** 説明の最初の 1 文（長ければ切る） */
export function summaryOf(desc: string, max = 110): string {
  const s = (desc || "").replace(/\s+/g, " ").trim();
  const cut = s.search(/[。．.](?=\s|$|[^0-9a-zA-Z])/);
  const first = cut >= 0 ? s.slice(0, cut + 1) : s;
  return first.length > max ? first.slice(0, max - 1) + "…" : first;
}

/** 引数の短い並び（例「deck_id（必須）・no（必須）・text_check」） */
export function argsOf(schema: ToolInfo["schema"]): string {
  const props = Object.keys(schema?.properties ?? {});
  if (!props.length) return "（引数なし）";
  const req = new Set(schema?.required ?? []);
  return props.map((p) => (req.has(p) ? `${p}（必須）` : p)).join("・");
}

function norm(s: string): string {
  return (s || "").normalize("NFKC").toLowerCase();
}

/** 言葉で点数をつける。名前に当たれば 3、説明に当たれば 1。全部の言葉が当たらないものは 0。 */
export function scoreOf(t: ToolInfo, words: string[]): number {
  if (!words.length) return 1;
  const n = norm(t.name), d = norm(t.description);
  let sc = 0;
  for (const w of words) {
    if (n.includes(w)) sc += 3;
    else if (d.includes(w)) sc += 1;
    else return 0;
  }
  return sc;
}

export type FindArgs = { query?: string; app?: string; name?: string; limit?: number };

/** 詳しく返す（説明の全文と引数の形）のは、当たりがこの数以下のとき */
export const DETAIL_AT_MOST = 3;

export function findTools(all: ToolInfo[], args: FindArgs) {
  const tools = all.filter((t) => !t.name.startsWith("more__"));
  // 名前で 1 本
  if (args.name) {
    const nm = args.name.trim();
    const t = tools.find((x) => x.name === nm);
    if (!t) return { ok: false as const, message: `${nm} という道具はありません。`, 近い道具: nearNames(tools, nm) };
    return { ok: true as const, count: 1, items: [detail(t)] };
  }
  // 何も渡さなければアプリの並び
  if (!args.query && !args.app) {
    const apps = new Map<string, string[]>();
    for (const t of tools) {
      const a = appOf(t.name);
      apps.set(a, [...(apps.get(a) ?? []), t.name]);
    }
    return {
      ok: true as const,
      使い方: "app にアプリの名前、query に言葉（空白で区切ると全部を含むもの）を渡すと、当たった道具だけ返す。name に道具の名前を渡すと説明の全文と引数の形を返す。",
      アプリ: [...apps.entries()].map(([app, names]) => ({ app, 本数: names.length, 例: names.slice(0, 3).map((n) => n.slice(app.length + 2)) })),
    };
  }
  const words = norm(args.query ?? "").split(/[\s　、,]+/).filter(Boolean);
  const app = args.app ? norm(args.app).replace(/__$/, "") : "";
  const limit = Math.min(Math.max(1, Math.floor(args.limit ?? 10)), 20);
  const hits = tools
    .filter((t) => !app || norm(appOf(t.name)) === app)
    .map((t) => ({ t, sc: scoreOf(t, words) }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc || a.t.name.localeCompare(b.t.name));
  const picked = hits.slice(0, limit).map((x) => x.t);
  const items = picked.length <= DETAIL_AT_MOST ? picked.map(detail) : picked.map((t) => ({ name: t.name, 説明: summaryOf(t.description), 引数: argsOf(t.schema) }));
  return {
    ok: true as const,
    count: hits.length,
    ...(hits.length > picked.length ? { 残り: hits.length - picked.length } : {}),
    items,
    ...(picked.length > DETAIL_AT_MOST ? { 次に: "引数の形まで見たい道具は name に名前を渡す。呼ぶときは more__call。" } : {}),
  };
}

/** 名前を間違えたときの近い道具（同じアプリ → 名前の言葉が重なるもの・5 本まで） */
export function nearNames(all: ToolInfo[], name: string): string[] {
  const tools = all.filter((t) => !t.name.startsWith("more__"));
  const app = norm(appOf(name));
  const words = norm(name).split(/__|_/).filter((w) => w.length >= 2);
  return tools
    .map((t) => {
      const n = norm(t.name);
      let sc = norm(appOf(t.name)) === app ? 2 : 0;
      for (const w of words) if (n.includes(w)) sc += 1;
      return { n: t.name, sc };
    })
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc || a.n.localeCompare(b.n))
    .slice(0, 5)
    .map((x) => x.n);
}

function detail(t: ToolInfo) {
  return { name: t.name, 説明: t.description, 引数の形: t.schema ?? {} };
}
