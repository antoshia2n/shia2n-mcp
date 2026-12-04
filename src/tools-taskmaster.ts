import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Env } from "./index.js";
import {
  handleTaskmasterTasks,
  handleTaskmasterAddTask,
  handleTaskmasterUpdateTask,
  handleTaskmasterCreateProject,
  handleTaskmasterDeleteProject,
  handleTaskmasterTemplates,
} from "./taskmaster.js";
import { getFirestoreToken } from "./taskmaster.js";
import { readAllTasks, summarizeTasks } from "./taskmaster-census.js";
import { titleTooLong, TITLE_MAX, parseSubOpsJson } from "./taskmaster-subs.js";
import { handleTaskmasterSaveTemplate, TPL_TITLE_MAX } from "./taskmaster-template-save.js";

const tooLong = (title: unknown) => {
  const e = titleTooLong(title);
  return e ? { content: [{ type: "text" as const, text: JSON.stringify(e) }] } : null;
};

/**
 * TaskMaster ツールを登録する。
 * Firestore から Naoki の未完了タスク・プロジェクトを取得・追加・更新・作成・削除する。
 * 命名規約：`taskmaster__<action>`（ダブルアンダースコアでアプリ名と機能を分離）
 *
 * v0.21.0：taskmaster__create_project / taskmaster__delete_project 追加
 *   依頼書：de27238b-8526-4529-9e7c-a26667d506e4
 */
export function registerTaskmasterTools(server: McpServer, env: Env): void {
  // v1.9.1：完了したタスクも含めて数だけを返す（haAku のホームの「行動の率」が出せるかを確かめるため）
  server.tool(
    "taskmaster__census",
    "TaskMasterのタスクを完了したものも含めて全部読み、数だけを返す。読むだけ・題名やメモは返さない。置き場（layout：v2 は1本ずつの tm_tasks）・総数・完了の印 true/false の数・アーカイブの数・終わった日（doneAt）が入っている完了の数と、最初と最後の日・月ごとの完了の数・status の値ごとの数・完了したタスクが持つ欄の名前と数を返す。読めなければ止める（0件と区別）。",
    {},
    async () => {
      if (!env.NAOKI_UID || !env.FIREBASE_SA_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
        throw new Error("TaskMaster の読み取り設定がありません（NAOKI_UID / FIREBASE_SA_EMAIL / FIREBASE_SA_PRIVATE_KEY）");
      }
      const token = await getFirestoreToken(env);
      const { layout, items, truncated } = await readAllTasks(token, env.NAOKI_UID);
      return { content: [{ type: "text" as const, text: JSON.stringify({ ok: true, readonly: true, layout, truncated, ...summarizeTasks(items) }, null, 2) }] };
    }
  );

  server.tool(
    "taskmaster__list_tasks",
    "TaskMasterに登録されているNaokiの未完了タスクとプロジェクト一覧を取得する。archived:false かつ completed:false のみ返す。秘書Claudeが毎朝起動時に呼び出す。戻り値は { tasks: [{id, title, status, priority, deadline, groupId, projectId, sub?, postponed?, postpones?}], projects: [{id, title, status, endDate}] }。sub はサブタスクがあるタスクだけ {n, done, pct（進捗率 %）, by（time＝見積もり時間で／count＝件数で）, est_total（見積もりの合計・分）, est_left（残り・分）, missing（見積もりが空の数）}。with_subtasks: true でサブタスクの中身 subtasks: [{id, title, done, est?（分）, memo?}] も返す（見積もりを入れる前に id を見るとき）。。postponed は TaskMaster の「先延ばし」で期限をずらした回数、postpones はその履歴（直近 10 回・at＝いつ・from＝元の期限・to＝新しい期限・why＝理由）で、先延ばしがあるタスクだけ",
    {
      with_subtasks: z.boolean().optional().describe("true でサブタスクの中身（id・名前・済み・見積もり・メモの頭）も返す。省略時は数と進捗率だけ"),
    },
    async (args) => {
      const res = await handleTaskmasterTasks(new Request(`https://shia2n-mcp.internal/taskmaster/tasks${args.with_subtasks ? "?with_subtasks=1" : ""}`), env);
      const data = await res.json();
      return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
    }
  );

  // v1.46.0：タスクのテンプレ（TaskMaster の画面で Naoki が作る進め方とチェックの型）を読む
  server.tool(
    "taskmaster__list_templates",
    "TaskMasterのタスクのテンプレ（同じ形の仕事の進め方・チェックの並びの型）の一覧を読む。読むだけ。taskmaster__add_task の前に呼び、足すタスクと系統が合うテンプレがあれば、その id を add_task の template_id に渡す。合うか迷うときは付けない。戻り値は { ok: true, count, templates: [{id, title, keywords, howto（頭の300字）, subtasks（名前）, priority, groupId, projectId}] }。0 件なら Naoki がまだ作っていない。テンプレを作る・直すのは taskmaster__save_template。",
    {},
    async () => {
      const res = await handleTaskmasterTemplates(env);
      const data = await res.json();
      return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
    }
  );

  // 2026-12-04（台帳 #205）：テンプレを Claude から作る・上書きする。消す道具は作らない（消すのは画面で）
  server.tool(
    "taskmaster__save_template",
    `TaskMasterのタスクのテンプレ（同じ形の仕事の進め方・チェックの並びの型）を作る・上書きする。作ったテンプレは画面の「テンプレで足す」にも、taskmaster__add_task の template_id にも、そのまま使える。作る前に taskmaster__list_templates で同じものが無いかを見る。id を渡さなければ新しく作り（title が要る・同じ名前が既にあれば作らずに { error: 'same title exists', id } を返すので、直すならその id で上書きする）、id を渡せばそのテンプレを上書きする（渡した欄だけ置き換え、渡さない欄は今のまま。subtasks を渡すとチェックの並びを丸ごと置き換える）。リンクと 5W1H（いつ・なぜ・誰が・誰に・基準）は画面で直す。消すのも画面で。groupId は時間帯の id（今のテンプレの groupId か、外れたときに返る 候補 から）、projectId は taskmaster__list_tasks の projects の id。null で外す。書けないとき（見つからない・名前が長い ${TPL_TITLE_MAX} 字超え・時間帯やプロジェクトが無い）は何も書かずに error を返す。画面と同時に保存したときは読み直して書く。戻り値は { ok: true, created（新しく作ったか）, template: {id, title, keywords, howto（頭の300字）, subtasks（名前）, priority, groupId, projectId} }（taskmaster__list_templates の 1 件と同じ形）。`,
    {
      id: z.string().optional().describe("上書きするテンプレの id（taskmaster__list_templates の id）。新しく作るときは渡さない"),
      title: z.string().optional().describe(`テンプレの名前（${TPL_TITLE_MAX} 字まで）。新しく作るときは必須`),
      keywords: z.string().optional().describe("合う言葉（読点・空白・カンマ区切り）。画面でタスク名を打ったときにこのテンプレを候補に出す手がかり"),
      howto: z.string().max(20000).optional().describe("進め方（テンプレを当てたタスクに出る正本の文）"),
      subtasks: z.array(z.object({ title: z.string(), minutes: z.number().int().min(0).max(100000).optional().describe("見積もり時間（分）") })).max(50).optional().describe("チェックの並び（上から順）。渡すと丸ごと置き換える。タスクに当てるとまっさらのチェックとして写る"),
      priority: z.enum(["high", "medium", "low"]).optional().describe("重要度。新しく作るときの既定は medium"),
      groupId: z.string().nullable().optional().describe("時間帯の id。null で外す"),
      projectId: z.string().nullable().optional().describe("プロジェクトの id（taskmaster__list_tasks の projects の id）。null で外す"),
    },
    async (args) => {
      const data = await handleTaskmasterSaveTemplate(args, env);
      return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
    }
  );

  server.tool(
    "taskmaster__add_task",
    `TaskMasterに新しいタスクを追加する。Firestoreのtasksドキュメントにタスクを書き込む。repeat で繰り返しタスク（毎週土曜の速報など）を 1 行で入れられる。足す前に taskmaster__list_templates を見て、系統が合うテンプレがあれば template_id を付ける（迷えば付けない）。付けると TaskMaster の画面の「テンプレで足す」と同じく、テンプレの重要度・まっさらのチェック・リンク・進め方が入る。subtasks で見積もり付きのサブタスクも足せる（v1.81.0）。題名は ${TITLE_MAX} 字まで（全角も半角も 1 字）。超えたら書かずに { error: 'title too long', 字数, 上限 } を返すので、題名は何をするかだけに縮め、詳しいこと（背景・手順・誰から・いつの話）は notes（画面のメモのタブ）に入れる。戻り値は { ok: true, task: {id, title, status, priority, deadline, groupId, projectId, repeat?, templateId?, sub?}, notes?（頭 200 字）, subtasks? }。template_id が見つからなければ { error: 'template not found' } で、タスクは足さない。`,
    {
      title: z.string().describe(`タスクのタイトル（必須・${TITLE_MAX} 字まで）。何をするかだけ。詳しいことは notes へ`),
      notes: z.string().optional().describe("メモ（TaskMaster の画面のメモのタブに出る）。背景・手順・誰からの話・いつの話など、題名に入らない詳しいこと。省略でなし"),
      status: z.string().optional().describe("ステータス。例: \"todo\" / \"in_progress\" / \"done\"。省略時は \"todo\""),
      priority: z.string().optional().describe("優先度。例: \"high\" / \"medium\" / \"low\"。省略時は \"medium\""),
      deadline: z.string().nullable().optional().describe("期限日（ISO 8601 形式。例: \"2026-05-14\"）。省略・null 可"),
      groupId: z.string().nullable().optional().describe("グループ ID。省略・null 可"),
      projectId: z.string().nullable().optional().describe("プロジェクト ID。省略・null 可"),
      repeat: z.enum(["daily", "weekday", "weekly", "monthly"]).optional().describe("繰り返し（daily＝毎日／weekday＝平日／weekly＝毎週／monthly＝毎月）。deadline が最初の回。済みにすると次の回が自動で入る。終わりの日は持てないので、終わる回を済みにしたあとに次の回を廃案にする。省略で繰り返しなし"),
      template_id: z.string().optional().describe("テンプレの id（taskmaster__list_templates の id）。重要度・時間帯・プロジェクトを指定しなければテンプレのものが入る。省略でテンプレなし"),
      subtasks: z.array(z.object({ title: z.string(), minutes: z.number().int().min(0).max(100000).optional().describe("見積もり時間（分）") })).max(50).optional().describe("サブタスク（チェック）。テンプレのチェックの後ろに足す。minutes を入れると見積もりになり、合計と進捗率が出る。省略でなし"),
    },
    async (args) => {
      const stop = tooLong(args.title);
      if (stop) return stop;
      const res = await handleTaskmasterAddTask(
        new Request("https://shia2n-mcp.internal/taskmaster/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(args),
        }),
        env
      );
      const data = await res.json();
      return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
    }
  );

  server.tool(
    "taskmaster__update_task",
    `TaskMasterのタスクを更新する。期限変更・ステータス変更・廃案（archived: true）に使う。指定したフィールドのみ上書きし、未指定フィールドは既存値を保持する。status を done にすると完了の印 completed・終わった日 doneAt・終わった時刻 completedAt（日本時間の ISO・v1.15.0）もそろえる（done 以外にすると空に戻す）。繰り返しタスクを done にすると、TaskMaster の画面と同じく次の回を作り next に返す（v1.32.0）。subtask_est でサブタスクの見積もり時間（分）を入れられる（v1.81.0・次の回にも持ち越す）。notes でメモを置き換え、notes_add で今のメモの末尾に足す（Naoki が書いたメモを残したいときは notes_add）。sub_ops でサブタスクを足す（add）・名前を変える（rename）・消す（remove）・別のタスクへ移す（move・済みの印と見積もりとメモを持っていく・元と先を 1 回でまとめて書く）。サブタスクは id で指す（list_tasks の with_subtasks で見る）。sub_ops は配列のほか、JSON の文字（sub_ops_json か sub_ops に文字で）でも受け取る。決まらないものが 1 つでもあれば何も書かずに error と今のサブタスクの一覧を返す。画面で同時に直されていたら { error: 'conflict' } で何も書かないので、読み直して呼び直す。title を渡すときは ${TITLE_MAX} 字まで（超えたら書かずに { error: 'title too long' }）。title を渡さなければ今の題名が長くても数えない。戻り値は { ok: true, task: {id, title, status, priority, deadline, groupId, projectId, repeat?, sub?}, notes?（頭 200 字）, subtasks?（subtask_est か sub_ops を渡したとき）, moved_to?（move の先のタスクとサブタスク）, next? } または { error: 'task not found' }。`,
    {
      task_id: z.string().describe("更新対象のタスクID（必須。taskmaster__list_tasks の id フィールド）"),
      title: z.string().optional().describe(`新しいタスク名（${TITLE_MAX} 字まで）。省略時は変更なし`),
      notes: z.string().optional().describe("メモを丸ごと置き換える（空文字で消す）。省略時は変更なし。notes_add と同時には渡さない"),
      notes_add: z.string().optional().describe("今のメモの末尾に足す（改行 1 つで続ける・今のメモは残す）。省略時は変更なし"),
      status: z.string().optional().describe("新しいステータス。例: \"todo\" / \"in_progress\" / \"done\"。省略時は変更なし"),
      priority: z.string().optional().describe("新しい優先度。例: \"high\" / \"medium\" / \"low\"。省略時は変更なし"),
      deadline: z.string().nullable().optional().describe("新しい期限日（ISO 8601 形式。例: \"2026-05-14\"）。null で期限削除。省略時は変更なし"),
      archived: z.boolean().optional().describe("true にすると廃案・アーカイブ扱い（論理削除）。省略時は変更なし"),
      projectId: z.string().nullable().optional().describe("紐付けるプロジェクトID。null でプロジェクト解除。省略時は変更なし"),
      groupId: z.string().nullable().optional().describe("紐付けるグループID。null でグループ解除。省略時は変更なし"),
      repeat: z.enum(["", "daily", "weekday", "weekly", "monthly"]).optional().describe("繰り返し（daily／weekday／weekly／monthly）。空の文字列で解除。省略時は変更なし"),
      sub_ops: z.union([z.array(z.object({
        op: z.enum(["add", "rename", "remove", "move"]).describe("add＝足す（title と minutes）／rename＝名前を変える（id と title）／remove＝消す（id）／move＝別のタスクへ移す（id と to_task）"),
        id: z.string().optional().describe("直すサブタスクの id（list_tasks の with_subtasks の id）。add では使わない"),
        title: z.string().optional().describe("add と rename の名前"),
        minutes: z.number().int().min(0).max(100000).optional().describe("add の見積もり（分）"),
        to_task: z.string().optional().describe("move の先のタスク id（1 回に 1 つのタスクだけ）"),
      })).max(50), z.string().max(20000)]).optional().describe("サブタスクの直し（配列。JSON の文字で渡してもよい）。直す前の並びで id を探す。1 つのサブタスクに 2 つの直しは当てない。subtask_est はこの直しのあとの並びに当たる。省略時は変更なし"),
      sub_ops_json: z.string().max(20000).optional().describe('sub_ops を JSON の文字で渡す（例 \'[{"op":"remove","id":"…"},{"op":"move","id":"…","to_task":"…"}]\'）。配列を渡せない道具・つなぎ直していないチャットから使う。sub_ops と同時には渡さない'),
      subtask_est: z.array(z.object({ subtask: z.string().describe("サブタスクの id（list_tasks の with_subtasks で見る）か名前"), minutes: z.number().int().min(0).max(100000).describe("見積もり（分）。0 で消す") })).max(50).optional().describe("サブタスクの見積もり時間を入れる・変える。決まらないもの（見つからない・同じ名前が 2 つ）が 1 つでもあれば何も書かずに error と今のサブタスクの一覧を返す。省略時は変更なし"),
    },
    async (args) => {
      if (args.title !== undefined) { const stop = tooLong(args.title); if (stop) return stop; }
      // 2026-11-30 午後：sub_ops を JSON の文字でも受け取る（sub_ops_json か、sub_ops に文字で届いたとき）
      const say = (o: object) => ({ content: [{ type: "text" as const, text: JSON.stringify(o) }] });
      if (args.sub_ops !== undefined && args.sub_ops_json !== undefined) return say({ error: "sub_ops と sub_ops_json は同時に渡せません", note: "何も書いていません" });
      const opsText = typeof args.sub_ops === "string" ? args.sub_ops : args.sub_ops_json;
      const { sub_ops_json: _j, ...rest } = args;
      let body: Record<string, unknown> = rest;
      if (opsText !== undefined) {
        const r = parseSubOpsJson(opsText);
        if (!r.ok) return say({ error: r.error, note: "何も書いていません" });
        body = { ...rest, sub_ops: r.ops };
      }
      const res = await handleTaskmasterUpdateTask(
        new Request("https://shia2n-mcp.internal/taskmaster/tasks/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        env
      );
      const data = await res.json();
      return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
    }
  );

  server.tool(
    "taskmaster__create_project",
    "TaskMasterに新しいプロジェクトを作成する。Firestoreのprojectsドキュメントにプロジェクトを書き込む。戻り値は { ok: true, project: {id, title, status, endDate} }。作成後のidをtaskmaster__add_taskやtaskmaster__update_taskのprojectIdに使う。",
    {
      title: z.string().describe("プロジェクト名（必須）"),
      status: z.string().optional().describe("ステータス。省略時は \"active\""),
      endDate: z.string().nullable().optional().describe("終了予定日（ISO 8601 形式。例: \"2026-12-31\"）。省略・null 可"),
    },
    async (args) => {
      const res = await handleTaskmasterCreateProject(
        new Request("https://shia2n-mcp.internal/taskmaster/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(args),
        }),
        env
      );
      const data = await res.json();
      return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
    }
  );

  server.tool(
    "taskmaster__delete_project",
    "TaskMasterのプロジェクトを削除する。配下タスクのprojectIdはnullにリセットされる（タスク自体は削除されない）。戻り値は { ok: true, deleted: project_id, tasks_reset: number } または { error: 'project not found' }。",
    {
      project_id: z.string().describe("削除対象のプロジェクトID（必須。taskmaster__list_tasks の projects[].id フィールド）"),
    },
    async (args) => {
      const res = await handleTaskmasterDeleteProject(
        new Request("https://shia2n-mcp.internal/taskmaster/projects/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(args),
        }),
        env
      );
      const data = await res.json();
      return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
    }
  );
}
