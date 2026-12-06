/**
 * shia2n-mcp エントリーポイント v0.55.0（版の実物は version.ts の APP_VERSION を見る）
 *
 * v0.8.0：GET /taskmaster/tasks・/taskmaster/diag 追加
 * v0.9.0：taskmaster__list_tasks 追加
 * v0.10.0：sales_manager__get_revenue_summary 追加
 * v0.11.0：slack_post_message 追加
 * v0.12.0：/taskmaster/diag に Bearer 認証追加
 * v0.13.0：POST /taskmaster/tasks・taskmaster__add_task 追加
 * v0.14.0：/diag 公開診断エンドポイント追加
 * v0.15.0：content_os__list_posts / content_os__get_post / content_os__search_posts 追加
 * v0.16.0：POST /taskmaster/tasks/update・taskmaster__update_task / content_os__update_score 追加
 * v0.17.0：inbox_review_assist 追加
 * v0.18.0：haAku__get_kpi_progress / haAku__get_daily_report 追加
 * v0.19.0：knowledge_tag_suggest 追加
 * v0.20.0：Cron ネタ9本メール追加（依頼書：3194c8d4-3517-4ad9-b996-fe53ca9cfe71）
 * v0.21.0：taskmaster__create_project / taskmaster__delete_project 追加（依頼書：de27238b-8526-4529-9e7c-a26667d506e4）
 * v0.22.0：taskmaster__update_task に projectId / groupId 追加（依頼書：e3756a13-2c72-441d-a6cf-f04c5ee73788）
 * v0.23.0：mn__create_lesson_from_youtube 追加（学ぶくん A S2先行解凍）
 * v0.24.0：content_os__list_slots / content_os__fill_slot 追加（依頼書：3619c6c1-c439-817f-9533-ee9b661830f4）
 * v0.25.0：content_os__create_slot 追加（依頼書：3619c6c1-c439-8128-9de8-fb5da46c209b）
 * v0.26.0：会員管理くん Phase 3 ③ UTAGE ポーリング追加（POST /utage/backfill）
 * v0.26.1：cron を 1 本（0,30 * * * *）に統合（Free プラン 5 本上限対策）
 *          ネタメールは handler 内の UTC 時刻判定で既存と同時刻（UTC 18:00 / 22:00）発火
 * v0.27.0：UTAGE を MCP から REST API に切り替え（api.utage-system.com/v1）
 *          scheduled 発火直後ログ + エラー再 throw で Cron Events に失敗記録
 *          GET /utage/diag 診断エンドポイント追加（認証不要）
 * v0.28.0：会員管理くん Phase 3 ④ 自動写像適用 cron 追加（15,45 * * * *）
 *          controller.cron で分岐して handleAutoMappingCron を呼び出す
 *          既存 UTAGE ポーリング（0,30）とは別 cron で 15 分後に reconciliation 実行
 * v0.29.0：会員管理くん Phase 4 スコープ A の members__* 3 本追加
 *          members__search / members__get / members__update
 *          認証は MEMBERS_INTERNAL_TOKEN（sync-utage-batch 用の MEMBERS_INTERNAL_SECRET とは別 Secret）
 *          リスク吸収 3 点（PII 禁止 8 種 / preview モード / 1req=1 会員）は会員管理くん本体側で実装
 *          仕様確定 Decision：https://www.notion.so/3949c6c1c4398176805ae41019b5a6ec
 * v0.30.0：運用効率化パッケージ v1.0 実装（Decision 3959c6c1-c439-818b-b56d-ddce1d9fe776 / 2026-07-06）
 *          ① munikis__get_context ツール追加（起動時 Notion fetch 4〜5 回を 1 呼び出しに圧縮）
 *          ② 週次レビュー起動テキストの #01-戦略室 Slack 自動投稿 cron 追加
 *            既存 "0,30 * * * *" の日曜 00:00 UTC（= 日曜 09:00 JST）分岐に相乗り（cron trigger 追加なし）
 *          NOTION_TOKEN / SLACK_WEBHOOK_01 は既存 Secret を再利用（追加設定不要）
 * v0.32.0：ContentOS 改良 v1.2 F6。content_os__add_post / bulk_add_posts /
 *          list_accounts / update_post を追加。list_posts に account_id・status、
 *          list_slots / search_posts に account_id を追加
 * v0.31.0：運用効率化パッケージ v1.0 施策② の実装方式を変更
 *          （方針変更 Decision 3959c6c1-c439-81f9-9cac-e2dd3a93ac0d / 2026-07-06）
 *          Slack 自動投稿 cron を廃止：cron-weekly-review.ts 削除・
 *          scheduled ハンドラから日曜 00:00 UTC 分岐削除・handleWeeklyReviewCron import 削除
 *          代替として munikis__get_context のレスポンスに weekly_review_due フラグを追加した。
 *          このフラグは 2026-08-15 に削除済み（週次レビューそのものが 2026-08-11 に廃止された）。
 * v0.33.0：ネタ9本メールに入切スイッチ（NETA_MAIL_ENABLED）を追加
 *          Anthropic 側の残高切れで毎日 2 回（JST 03:00 / 07:00）失敗が続くため、
 *          Naoki の方針「一旦止める」を受けて既定を止まる側にする。
 *          NETA_MAIL_ENABLED が "1" のときだけ実行し、それ以外（未設定を含む）は
 *          失敗ではなく通常のログを残して静かに飛ばす。
 *          再開・停止は Cloudflare 側の Secret の入切だけででき、アップロード不要。
 *          現在の入切状態は GET /diag の switches.neta_mail で確認できる。
 * v0.34.0：自動で動くものの実行記録を追加（cron-log.ts）
 *          判断記録：https://www.notion.so/3b29c6c1c4398113bc59df5a566ea591
 *          Zeus 同期 / UTAGE ポーリング / ネタ9本メールの 3 つについて、
 *          いつ・成否・件数・失敗原因を KV に残す。見る場所は既存の 2 つ
 *          （GET /diag の last_runs と munikis__get_context の recent_runs）。
 *          Zeus は起動までしか関与しないため件数は null（件数は zeus-worker 側）。
 *          連絡ツールへの通知はこの版では残す（移行の間に異常を落とさないため）。
 * v0.35.0：連絡ツールへの異常通知を削除（第2便）
 *          判断記録：https://www.notion.so/3b29c6c1c4398113bc59df5a566ea591
 *          cron-utage-polling.ts の notifyDevSlack（呼び出し 2 か所と関数本体）を削除。
 *          UTAGE ポーリングは v0.34.0 で実行記録が動いていることを実機で確認済みのため、
 *          置き換え先が用意できてから外す順序になっている。
 *          あわせて、部分失敗のときに投げるエラーへ失敗したアカウントと理由を載せた。
 *          通知文にしか入っていなかった情報が、削除で失われるのを防ぐため。
 *          SLACK_WEBHOOK_03 の Secret 削除は Naoki 作業（この版の反映後）。
 * v0.36.0：連絡ツール（Slack）の名残を削除（第3便・Naoki 承認 2026-08-04）
 *          正本 Decision：Slack 完全廃止・申し送りルート再定義（2026-07-26）
 *          ① slack_post_message の道具を廃止（tools-slack.ts の import と登録を削除）。
 *            道具として残っていると、廃止済みの経路を他のチャットが使えてしまうため。
 *          ② 廃止済みの週次レビュー投稿（cron-weekly-review.ts）は v0.31.0 で
 *            「削除」と記録されていたが実物が残っていた。呼び出しは 0 か所。
 *          ①② のファイル本体の削除は Naoki が GitHub の画面で行う（アップロードでは消せないため）。
 *          Env の SLACK_WEBHOOK_01〜04 は点検画面が名前を参照しているため宣言だけ残す。
 * v0.37.0：点検画面から使っていない設定を外す（第4便）
 *          タスク：https://www.notion.so/3b19c6c1c43981a89d6adfb0e363e68d
 *          ① /diag の項目から SLACK_WEBHOOK_01〜04 を削除（diag.ts v0.17.0）。
 *          ② /utage/diag から SLACK_WEBHOOK_03 の項目を削除（handle-utage-diag.ts v1.1.0）。
 *          ③ Env の SLACK_WEBHOOK_01〜04 の宣言を削除（読む側が居なくなったため）。
 *          点検画面の 23 項目を全件、末端まで呼び出しを辿って確認した結果、
 *          読まれていないのはこの 4 件だけだった。他の 19 件はすべて現役。
 *          Cloudflare 側の Secret 4 本の削除は、この版の反映後に Naoki が行う。
 *          あわせて、冒頭の版表記（v0.34.0 のまま）と MCP サーバーの版（0.32.0 のまま）が
 *          実物とずれていたので、いずれも 0.37.0 にそろえた。
 * v0.38.0：haAku__update_goals 追加（把握くんの目標値を書き換える道具・2026-08-05）
 * v0.39.0：控えの失敗を外から読めるようにする（2026-08-06）
 *          2026-08-06 の初回実行が失敗し、対象 181 件のうち 40 件しか書けなかったが、
 *          理由が目録（R2）の中にしか無く、外から原因を判別できなかった。
 *          ① cron-backup.ts v1.1.0：失敗の理由を文言ごとに数え、実行記録の文面に
 *             「理由ごとの件数（上位3種）」「最後に書けた場所」「最初に失敗した場所」
 *             「取り切れていない表」を載せる。目録を外へ見せる口は作らない
 *             （表の名前が漏れるため）。
 *          ② munikis__backup_now 追加：控えを手で 1 回動かす。毎日 4 時を待たずに
 *             直したことの効き目を確かめられる。中身は自動実行と同じ処理を呼ぶだけ。
 * v0.40.0：控えを分けて取る（2026-08-06）
 *          v0.39.0 で理由が読めるようになり、原因が確定した。
 *          132 件すべてが「1 回の実行での外部呼び出しが多すぎる」で落ちていた。
 *          表ごとの問題ではなく、1 回の実行あたりの上限に当たっていた。
 *          ① cron-backup.ts v2.0.0：進み具合を KV に残し、JST 04:00 から 15 分おきに
 *             続きから処理する。締めは JST 06:45。そろった回だけ記録を残す
 *             （毎回残すと 5 件の枠が 1 日で埋まるため）。時間内に終わらなければ
 *             最後の回で失敗として記録する。
 *          ② 2 万件を超える表は .part2 .part3 … と分けて書き出す（audit_logs 対応）。
 *             1 つの塊にまとめないのは、大きな中身を一度に抱えると実行が落ちるため。
 *          ③ munikis__backup_now は「1 回で全部」から「1 回ぶん進める」に変更。
 *             finished が true になるまで繰り返し呼ぶ。restart で最初からやり直せる。
 *          cron 枠は増やしていない（既存の 2 本に相乗り）。設定の追加も不要。
 * v0.41.0：履歴の印が付いた 13 本を控えの対象から外す（2026-08-06）
 *          181 本の仕分けで、控えの大きさの 69% を履歴系 13 本が占めると分かった。
 *          控えの目的は「全部消えたときに事業を復旧できること」に絞られており、
 *          履歴系は対象外と決まっている。これはその実行。
 *          ① cron-backup.ts v2.1.0：EXCLUDED_TABLES の 13 本を対象から外す。
 *             表そのものは消さない。外した名前は目録に残す。
 *          ② 書き出した大きさを数え、目録と実行記録の文面に載せる。
 *             保管庫の画面を見に行かなくても 1 日分の大きさが分かるようにする。
 *          ③ 同じ日に前の版が書き出した外し対象の控えが残っていれば片づける。
 *             残すと使用量が減らず、外した効果が数字に出ないため。
 * v0.42.0：控えから戻す試しの道具を追加（2026-08-06）
 *          控えは取れているが一度も戻していない。戻せなければ取っている意味が無いので、
 *          実際に 1 本通して確かめられるようにする。
 *          munikis__restore_test：書き戻す先は「元の名前 + _restore_test」に固定。
 *          呼ぶ側から本番の表を指定できない作りにしてある。
 *          件数が 5000 を超える表は断る（1 回の実行での上限に当たるため）。
 * v0.43.0：起動のまとめ取得の取りこぼしを直す（2026-08-08）
 *          munikis-client.ts のみ変更。3 点。
 *          ① ページ送りが無く、Sessions は先頭 100 件、Decisions と Tasks は先頭 30 件しか
 *             見ていなかった。実物は 240 / 291 / 317 件。並べ替えは取ったあとに
 *             手元でやっていたため「直近 30 件」にもなっていなかった。
 *          ② 除外する状態の名前が実物と食い違っていた（Tasks は「破棄」ではなく「廃案」。
 *             Decisions に「完了」「破棄」は存在しない）。撤回を除く現行の見え方は変えていない。
 *          ③ 未完了の総数・担当別の内訳・呼び出したチャットの担当ぶんの一覧を返すようにした。
 *             起動のたびに担当で数え直す手作業をなくすため。
 * v0.44.0：版番号の置き場を 1 つにする（2026-08-08）
 *          それまで版番号は 2 か所にあった。ここ（道具の名乗り）と diag.ts（点検画面が
 *          返す値）で数え方が別で、点検画面には 0.18.0 と出ていた。実物より 25 古い。
 *          src/version.ts を新設し、どちらもそこを読む形にした。版を上げるときは
 *          version.ts の 1 行だけを書き換える。
 * v0.45.0：売上管理に月の売上を記録する口を追加（2026-08-09）
 *          依頼：https://www.notion.so/3b39c6c1c4398171997ad5fc5d8c8918
 *          sales_manager__record_monthly_revenue を追加。tools-sales-manager.ts のみ変更。
 *          書き先は売上管理側に新設した受け口 /api/sm-record で、合言葉が必須。
 *          既存の画面用の書き込み口には触れていない（画面は合言葉を持てないため）。
 *          触れる行は名前が「YYYY-MM 事業名（自動）」の形のものだけに縛ってあり、
 *          Naoki が手で入れた行には当たらない。設定の追加は無し
 *          （SALES_MANAGER_INTERNAL_SECRET を読み取りと共用する）。
 * v0.46.0：Buffer の反応の数字を ContentOS の成績へ戻す取り込みを毎日 1 回起動（2026-08-09）
 *          依頼：https://www.notion.so/3b59c6c1c439818c9224ed5c9bfab9b8
 *          ① cron-contentos-metrics.ts を新設。UTC 03:00（JST 12:00）の 1 回だけ、
 *             ContentOS の /api/internal/sync-buffer-metrics を叩く。
 *             本体は ContentOS 側にある（投稿の表を持っているのが向こうだけのため）。
 *             cron の枠は増やしていない（既存の 0,30 に相乗り）。
 *          ② content_os__sync_buffer_metrics を追加。手で 1 回動かして確かめる用。
 *          ③ cron-log.ts に contentos_metrics を足した。これで /diag の last_runs と
 *             munikis__get_context の recent_runs に自動で出る。
 *          設定の追加は無し（CONTENT_OS_API_BASE と CONTENT_OS_INTERNAL_SECRET を
 *          既存の読み書きと共用する）。Buffer の鍵は ContentOS 側にだけ置く。
 * v0.47.0：置き場が生きているかを 1 画面で見る口を追加（GET /place-check・place-check.ts 新設）
 *          タスク：https://www.notion.so/3b99c6c1c43981ea86cde8be9a14c1bf
 *          置き場の一覧（Systems）の全行を読み、本番の住所が入っている行を並べて叩き、
 *          名前と「開く／応答はあるが開かない／開かない／住所の登録が無い」を返す。
 *          住所の一覧はこのコードに持たず、毎回 Notion 側を読む（食い違いを作らないため）。
 *          対照として shia2n-mcp 自身の行を必ず見て、そこが開いていなければ
 *          結果全体を信頼できないと返す。
 *          1 回の実行で外へ出す呼び出しは 40 本で頭打ちにした（無料の枠は 50 本。
 *          2026-08-10 に Zeus の取り込みがこの上限で落ちているため）。
 * v0.48.0：置き場の点検の口を 2 回叩く形にした（place-check.ts）
 *          タスク：https://www.notion.so/3b99c6c1c4398107bbccf34015d25d69
 *          1 回目は HEAD、そこで 200 番台が返らなかった行だけ 2 回目に GET で確かめ直す。
 *          きっかけは記録くんで、画面は普通に出るのに HEAD にだけ 500 を返す作りだった。
 *          このままだと呼ぶたびに同じ確かめをやり直すことになる。
 *          外への呼び出しが上限に当たらないよう、叩く先を 30 本・確かめ直しを 12 本で
 *          頭打ちにした（最悪でも 一覧の取り込み 2 ＋ 30 ＋ 12 で 44 本・無料の枠は 50 本）。
 * v0.49.0：売上管理の住所の関門を機械から通れるようにした（2026-08-12）
 *          タスク：https://www.notion.so/3b69c6c1c43981d9b56cf08f01c633af
 *          売上管理（sales-manager.shia2n.jp）の手前に Cloudflare Access の関門を
 *          置くため、そこを通って呼ぶ側にサービス用の合言葉を載せる。
 *          ① src/cf-access.ts を新設。CF-Access-Client-Id と
 *             CF-Access-Client-Secret の 2 つを、両方そろっているときだけ見出しに載せる。
 *          ② tools-sales-manager.ts の取得 5 本（/api/sm-payments・sm-contracts・
 *             sm-singles・sm-businesses・sm-budgets）と書き込み 1 本（/api/sm-record）に
 *             その見出しを足した。売上管理側の受け口が見る合言葉（Authorization）は
 *             別物で、両方送る。
 *          ③ diag.ts の疎通確認でも、売上管理の行だけ合言葉を載せて叩く。
 *             載せないと、アプリが生きていてもログイン画面に跳ね返されて
 *             「開かない」と出るため。あわせて 2 つの設定の有無を点検の口に出した。
 *          関門がまだ無い住所へ送っても余分な見出しとして無視されるだけなので、
 *          先にこちらを反映し、動くことを見てから関門をかける順番が採れる。
 * v0.50.0：関門の合言葉の「形」を点検の口に出した（2026-08-12・diag.ts のみ変更）
 *          きっかけ：関門をかけたあと、設定は「あり」なのに機械が通れない状態になった。
 *          あり／なし だけでは、貼り付けのときに一部が欠けた値も「あり」に見えるため、
 *          値が悪いのか決まりが悪いのかを画面から切り分けられなかった。
 *          出すのは 文字数・末尾が .access か・前後の空白の有無 の 3 つだけで、
 *          値そのものは絶対に出さない（点検の口は認証なしで開けるため）。
 * v0.51.0：会員管理くんを叩く 6 本にも関門の合言葉を載せた（2026-08-13）
 *          タスク：https://www.notion.so/3b99c6c1c439817f9d1de0db7d444f08
 *          会員管理くん（members.shia2n.jp）の手前に Cloudflare Access の関門を
 *          置くため、そこを通って呼ぶ側にサービス用の合言葉を載せる。
 *          売上管理（v0.49.0）と同じ形で、合言葉は同じ 2 つを使い回す
 *          （CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET・追加の設定は要らない）。
 *          ① cf-access.ts が受け取る型を、必要な 2 つだけを持つ形に広げた。
 *             tools-members.ts は自分用の小さな型を持っており Env を渡せなかったため。
 *          ② 会員管理くんを叩く 6 本すべてに見出しを足した。
 *             30 分ごとの読者の取り込み（cron-utage-polling → sync-utage-batch）／
 *             15 分と 45 分の自動写像（cron-auto-mapping → apply-auto-mapping-batch）／
 *             取り込み直しの口（handle-utage-backfill → sync-utage-batch）／
 *             members__search・members__get・members__update の 3 本／
 *             点検の口（handle-utage-diag の会員管理くんへの疎通確認）。
 *             会員管理くん側の受け口が見る合言葉（Authorization）は別物で、両方送る。
 *          関門がまだ無い住所へ送っても余分な見出しとして無視されるだけなので、
 *          先にこちらを反映し、動くことを見てから関門をかける順番が採れる。
 * v0.52.0：しあらぼ管理の道具を作り直し、書く道具を 1 本足した（2026-08-15）
 *          依頼書：https://www.notion.so/3bd9c6c1c439819a9b1ee47437e09cf4
 *          ① 読む 2 本が、表の列を道具の中に名前で並べて持っていたため、
 *             2026-08-15 に列を 32 から 22 へ入れ替えたときに落ちていた
 *             （一覧＝400 で停止・1 件＝消えた列を空文字で返す）。
 *             同じことは 2026-08-07 にも起きている（存在しない email を返し続けた）。
 *             2 回目のため個別の直しをやめ、列を指定せずに取って、
 *             返さない列だけを名前で持つ形に変えた。列が増減しても落ちない。
 *          ② 書く道具 shiarabo__update_student を追加。1 回 1 人・
 *             氏名と連絡先は書き換え不可・preview で前後の値だけ確認・
 *             書いたあとに取り直して結果を返す（会員の道具と同じ形）。
 *          ③ 段階（S0〜S4）の日本語への言い換えを外した。値そのものを
 *             領域の名前へ入れ替える方針になり、古い対応表が当たらないため。
 *          変えたのは src/tools-shiarabo.ts と src/version.ts のみ。
 *
 * v0.53.0：数字の 1 画面（把握くん）の上位の目標 2 欄を毎晩 1 回入れる（2026-08-16）
 *          依頼書：https://www.notion.so/3be9c6c1c439818992dccf7adb533c5a
 *          判断記録：https://www.notion.so/3be9c6c1c439811880f1f73726d4bae2
 *          ① cron-haaku-fill.ts を新設。UTC 18:30（JST 03:30）の 1 回だけ、
 *             売上管理の当月の確定を万円に直したものと、しあらぼ管理の
 *             アーカイブを除いた人数を、把握くんの上位の目標へ書く。
 *             cron の枠は増やしていない（既存の 0,30 に相乗り）。
 *          ② tools-haaku.ts に applyKgiCurrents を足した。現在値の書き換えだけを
 *             切り出したもので、道具の側の作りは変えていない。
 *          ③ tools-sales-manager.ts の getRevenueSummary を export にした。
 *             同じ集計をもう 1 つ書くと、片方だけ直したときに食い違うため。
 *          ④ cron-log.ts に haaku_fill を足した。これで /diag の last_runs と
 *             起動時の状態取得にも出る。
 *          インプは入れない。ContentOS は投稿ごとの累計の表示回数を上書きで
 *             持つだけで、日ごとの増分を残していないため、その日ぶんの値を
 *             作れない（2026-08-16 Naoki 判断で人が入れる側に残す）。
 *
 * v0.54.0：インプ（日次）を毎晩 3:30 から外し、手前の数字を消す口を足した（2026-08-17）
 *          この 1 つ前の 0.53.0 のときに、版を上げずにインプ（日次）を足した回がある。
 *          そのときの中身：ContentOS に日ごとの表示回数を返す口を置き、
 *          cron-haaku-fill.ts から 21 日ぶんを毎晩入れ直す形にし、
 *          tools-haaku.ts に haAku__add_kpi と 2 つの切り出しを足した。
 *          履歴に行を足していなかったので、ここに残す。
 *          今回（0.54.0）で変えたのは 4 つ。
 *          ① cron-haaku-fill.ts からインプ（日次）を外した。入れるのは
 *             着金としあらぼの 2 つに戻る。取り下げの理由は不具合ではなく、
 *             入れていた数字を見る予定が無いこと（Naoki 判断）。
 *             足した側は 1 度も動いていない（初回の 03:30 より前に外した）。
 *          ② tools-haaku.ts に haAku__remove_kpi を足した。手前の数字を
 *             1 本消す口。外す印を持つのは上位の目標だけで、手前の数字は
 *             名前を変えても月次目標を外しても画面に出続けるため、
 *             画面から外す道は欄を消すしかない。日ごとの記録に数字が
 *             1 件でも入っていれば、件数を添えて何も書かずに止める。
 *          ③ tools-haaku.ts から applyKpiDailyValues と listKpiDefs を落とした。
 *             ①で呼び元が 0 になったため。
 *          ④ ContentOS 側の日ごとの表示回数を返す口はそのまま残した。
 *             呼ばれなくなるだけで害が無く、消すと手が 1 回増えるため。
 *             使っていない口として 8/24 の仕分けに載せる。
 * v0.55.0：公式サイト（シアニンの積み上げラボ）の道具 6 本を呼ぶようにした（2026-08-18）
 *          依頼書：https://www.notion.so/3bf9c6c1c43981ee81e8cf692af8f83b
 *          tools-tsumiage.ts は 0.54.0 のあとに先へ置いてあり、どこからも
 *          呼ばれていなかった。この版で index.ts から呼ぶ。
 *          見る表は tl_contents / tl_note_links / tl_users の 3 本（2026-08-18 作成）。
 *          tl_users（ログインした人）はこの道具から触らない。連絡先が入るため、
 *          書くのは画面の側の口だけにする。消す道具も作らない（status を archived にする）。
 *          設定の追加は無い（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v0.56.0：学ぶくんにセミナーアーカイブを入れる道具を 2 本足した（2026-08-24）
 *          依頼書：https://www.notion.so/3c69c6c1c439817fa18dcd0931f9bb54
 *          mn__peek       … 読むだけ。表の欄と今ある棚を返す
 *          mn__put_seminar … 一覧の 1 行を入れる。年の棚が無ければ作る
 *          学ぶくんの画面の口は Firebase のログインの証明を要求し、MCP 側から
 *          その証明は作れない。よって画面と同じ表へ Supabase 経由で直接書く。
 *          見る表は mn_programs / mn_courses / mn_contents の 3 本と、
 *          読むだけで mn_curriculums / mn_curriculum_programs の 2 本。
 *          画面の口で棚を作ると Notion のプロジェクトDBにも行が増えるが、
 *          この道具は表へ直接書くので増えない（増やさないことを選んでいる）。
 *          設定の追加は無い（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v0.57.0：学ぶくんの道具を直した（2026-08-24・同じ日の 2 回目）
 *          ① 日付を題名から外した。題名は題名だけにし、日付は「説明」の先頭と
 *            本文の先頭に置く。学ぶくんに日付の欄が無く、一覧の札は題名と
 *            その下の説明の 2 行で出るため、説明の先頭に置くと別の行に出る。
 *          ② 同じものかどうかの見分けを、題名から日付に変えた。題名を後から
 *            直しても同じ 1 件として扱われ、二重にならない。
 *          ③ 1 回の呼び出しで最大 50 本まで入るようにした（142 本を 142 回に
 *            しないため）。渡された行に同じ日付が 2 つあれば 1 行も書かずに止まる。
 *          日付の欄そのものを足すのは別の行にした。学ぶくん本体の画面 4 か所を
 *          直す必要があるため。並び順の欄に 20240110 の形で入っているので、
 *          欄を足した日にそこから写せる（データの作り直しは要らない）。
 * v0.58.0：学ぶくんに、配る先を作る道具を 2 本足した（2026-08-24・統括の判定 7）
 *          mn__put_curriculum … カリキュラムを作り、プログラムと学ぶ人を結ぶ
 *          mn__learner_view   … 学ぶ人の画面に何が出るかを、画面と同じ道すじで返す
 *          あわせて mn__peek に、棚ごとの件数と、会員とカリキュラムの結びを足した。
 *          会員は番号だけを返し、名前と連絡先は返さない。
 *          学ぶ人の画面は管理者では開けない（管理者は会員側に入れない作り）ため、
 *          出る・出ないの判定は mn__learner_view で行う。
 *          見る表は mn_curriculums / mn_curriculum_programs / mn_member_curriculums の
 *          3 本と、読むだけで shr_members。設定の追加は無い。
 * v0.61.0：進化ラボに記事を 1 本入れる口を新設した（2026-08-25）
 *          evolab__put_article。受け口は shia2n-site の /api/ingest/contents。
 *          設定を 2 つ足した：SITE_API_BASE（省略可）と SITE_INGEST_SECRET。
 * v0.60.0：学ぶくんの棚の中の題名を、目に頼らず突き合わせられるようにした（2026-08-25）
 *          依頼書：https://www.notion.so/3c69c6c1c4398149a2abf111295e8883
 *          mn__titles を新設（読むだけ）。棚を指定すると、その棚の全行の
 *          題名・動画の番号・マインドマップの住所と、1 行ごと／棚ごとの指紋
 *          （題名の文字数と FNV-1a の要約値）を返す。
 *          なぜ指紋か：題名そのものを突き合わせるには、返ってきた文字を
 *          もう一度こちらの応答へ書き写す工程が入る。その二度目の書き写しで
 *          無意識に直してしまうと、差 0 件と出て誤りが隠れる（2026-08-24 に
 *          題名の取り違えが 2 回続き、どちらも目で拾っていた）。
 *          数で比べれば 1 文字違っても必ずずれる。
 *          マインドマップの住所を一緒に返すのは、第 2 便（カレッジ）で
 *          新しく入る本数を、すでに入っている分を引いて機械で出すため。
 * v0.59.0：学ぶくんの棚の名前と、同じ行かどうかの鍵を選べるようにした（2026-08-24・統括の判定 10〜13）
 *          依頼書：https://www.notion.so/3c69c6c1c439817fa18dcd0931f9bb54
 *          ① mn__put_seminar に course_title（棚の名前をそのまま指定）と
 *            match_by（鍵：date か video_url）を足した。1 行ごとの order_index と、
 *            本文の先頭に置く日付の呼び名（date_label）も渡せるようにした。
 *            棚が「◯◯年」しか作れず、鍵が日付に固定されていたため、
 *            「その他のアーカイブ」を作ることも、同じ公開日の行を入れることもできなかった。
 *            限定公開 331 本の公開日は 123 通りしかなく、1 日に 33 本ある日がある。
 *          ② mn__video_urls を新設（読むだけ）。今の棚が持っている動画の番号を返す。
 *            YouTube の全件から引いて、まだ入れていない本数を機械で確定するために使う。
 *          ③ mn__fix_backslash を新設。題名・説明・本文の中の「\#」を「#」に直す。
 *            原稿を文章の形で取り出すと「#」の前に逆斜線が付くため、その残りを落とす。
 *            残っているかを読む口が無いので、直す口が「何件変わったか」を返す形にした。
 *            触るのはこの 2 文字だけで、他の逆斜線には触らない。
 *          ★ 鍵に video_url を使うのは原稿に無い動画を入れるときだけ。年の棚の 142 行には
 *            同じ動画を指す行が 1 組あり（2025 年 9/23 と 9/24）、この鍵で流し直すと
 *            1 本に潰れて 2025 年が 73 から 72 になる（統括の判定 12）。
 *          変えたのは src/tools-manabu-seminar.ts と src/version.ts と src/index.ts のみ。
 *          設定の追加は無い（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 *
 * v0.62.0（2026-08-26 開発部）：お金を守るくんの口 5 本を新設した。
 *          okane__shortage（口座ごとの不足額と入れる期限）／okane__list_plans／
 *          okane__upsert_plan（対で登録された予定は片方を動かすともう片方も動く）／
 *          okane__put_balance（過ぎた予定を済にしてから実残高を入れ、予測との差を出す）／
 *          okane__morning_line（毎朝の報告に足す 1 行。条件に当たらない日は null）。
 *          表は Supabase の mo_accounts / mo_plans / mo_balances。
 *          画面は作らない（毎日開く器を増やすと、開かない日が来てその日に漏れるため）。
 *          口座番号・カード番号・ログイン情報を持つ列は 1 つも無い。
 *          変えたのは src/tools-money.ts（新規）と src/version.ts と src/index.ts のみ。
 *          設定の追加は無い（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 *
 * v0.63.0（2026-08-27 開発部）：お金を守るくんの口から、日付を過ぎた未入金を
 *          積み上げから外した。画面（okane-mamoru-kun の src/lib/calc.js）は
 *          2026-08-27 に外しており、この口だけが古いまま残っていた。
 *          同じ数字を 2 か所が別々に出す状態だったので、判定をそろえた。
 *          ・積み上げに入れないもの 2 つ：日付が決まっていない動き／日付を
 *            過ぎたのに済になっていない入金
 *          ・外した未入金は捨てず、別枠「不足の原因」として返す
 *            （okane__shortage と okane__morning_line の両方）
 *          ・okane__morning_line は、不足が出ている口座に未入金があるときだけ
 *            1 行の後ろに「不足の原因：未入金 ◯ 件・◯ 円」を付ける
 *          ・okane__put_balance は変えていない。実残高を入れるときは、入金が
 *            未のまま過ぎた分も予測に含めたうえで差を出す形が正しい（差が出る
 *            ことが登録漏れの検出器になっているため）。画面の predictedAt も同じ
 *          変えたのは src/tools-money.ts と src/version.ts と src/index.ts のみ。
 *          設定の追加は無い。
 *
 * v0.66.0（2026-08-28 開発部）：学ぶくんの件数を、所属の表から引くように直した。
 *          症状：管理画面では 334 件が新しい 11 コースへ振り分けられているのに、
 *          mn__learner_view が返す新設 11 コースの件数が全部 0 だった。
 *          原因：2026-08-27 に所属を mn_content_courses へ移したが、この置き場の
 *          道具は mn_contents.course_id しか見ていなかった（mn_content_courses と
 *          いう文字列がこの置き場に 1 つも無かった）。学ぶくん本体は同じ日に
 *          直っており、直っていなかったのは測る側だけ。
 *          直した中身：
 *          ・courseMembership() を新設。mn_content_courses と mn_contents.course_id の
 *            両方を足して、同じ組み合わせは 1 回だけ数える（あとから入った行は
 *            course_id しか持たないため、片方だけでは数が合わない）
 *          ・sbGetAll() を新設。1000 行ずつ最後まで取る。所属の表は 1 件につき
 *            複数行になるので、1 回きりの取得だと既定の上限で黙って切れる
 *          ・mn__peek と mn__learner_view の件数をこの地図から出す形にした
 *          ・両方の返りに「所属の表の行数」を足した。0 なら読めていないと分かる
 *          変えたのは src/tools-manabu-seminar.ts と src/version.ts と src/index.ts のみ。
 *          設定の追加は無い。
 *
 * v0.67.0（2026-08-28 開発部）：mn__put_seminar が所属の表にも書くようにした。
 *          穴：学ぶくんの画面は 2026-08-27 から mn_content_courses を見る形になったが、
 *          この道具は mn_contents.course_id にしか書いていなかった。よって、この道具で
 *          入れたセミナーだけが生徒の画面に出ない状態だった（今ある 337 件は
 *          移行のときに全部写してあるので実害は出ていない。次に入れる分から出る）。
 *          直した中身：sbLinkContentToCourse() を新設し、行を足したときも書き換えた
 *          ときも、同じ組み合わせを所属の表へ 1 行入れる。既に同じ組があれば何もしない
 *          （PostgREST の resolution=ignore-duplicates）。
 *          これで、学ぶくんへ書く道は 3 つとも所属の表を書く形にそろった
 *          （管理画面の新規作成・管理画面のコース付け替え・この道具）。
 *          変えたのは src/tools-manabu-seminar.ts と src/version.ts と src/index.ts のみ。
 *          設定の追加は無い。
 *
 * v0.69.0（2026-09-05 開発部）：会員の門番を 1 口ここに載せた（src/gate.ts を新設）。
 *          背景：会員の仕組みを作り直す段で、2026-09-05 に新しい表 4 本を作った
 *          （member / member_entitlement / member_subscription / auth_attempt）。
 *          設計の正本：https://www.notion.so/3d19c6c1c43981579dc0ded0a37f53ab の【新】の節。
 *          足した口は 3 つ。
 *            POST /gate/resolve   本人の券だけを受け取り、人と権利の一覧を返す
 *            GET  /gate/attempts  入ろうとした記録を日ごと・符号ごとに数えて返す（合言葉が要る）
 *            GET  /gate/diag      立っているかだけを返す（認証不要・秘密の値は返さない）
 *          旧との違いで大事なところ 2 つ。
 *            ① 住所や本文に付いてきた番号・メールを一切見ない。使うのは券を検証して
 *               取り出した値だけ（なりすませないようにするため）。
 *            ② 「見つからない」と「引けなかった」を別の符号にする（not_found と
 *               lookup_failed）。旧はここを混ぜたため、壊れているのか居ないのかが
 *               分からず 2 日かかった。
 *          券の検証は Google の公開鍵で署名を確かめる形で、この置き場の中だけで完結する
 *          （新しい設定・新しい秘密の値は 1 つも要らない）。
 *          置き場をここにしたのは、Supabase の鍵をすでに持っていて、公開なので
 *          開発部が全文を読めるため。将来 自前の入れ物へ移すときは、この 1 ファイルと
 *          この分岐 3 つを移すだけで済む。
 *          変えたのは src/gate.ts（新設）と src/index.ts と src/version.ts のみ。
 *          設定の追加は無い（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 *
 * v0.70.0（2026-09-08 開発部）：門番を統括の道具に包み、権利を手で足す・外す手を付けた
 *          （src/tools-gate.ts を新設）。
 *          包んだ理由：統括が使う口は /gate/attempts と /gate/diag の 2 つで、
 *          どちらも合言葉つきの住所を直接叩く形だった。道具にすれば MCP の入口の
 *          検証がそのまま効くので、新しい合言葉を 1 つも配らずに済む。
 *          /gate/resolve は包まない（本人の券そのものが認証のため。道具にすると
 *          「券なしで人を引く口」になる）。
 *          権利の読み書きを足した理由：2026-09-07 の判断記録で「解約した人の権利は
 *          手で剥奪する」と決めたのに、新しい member_entitlement へ書く手が
 *          1 つも無いことが 2026-09-08 に実測で分かった（この置き場の全文を
 *          対照つきで数えて、触っているのは src/gate.ts の読み取り 1 か所だけ）。
 *          足した道具は 5 つ。
 *            gate__diag                立っているかと表 3 本の行数
 *            gate__attempts            入ろうとした記録を日ごと・符号ごとに数える
 *            gate__entitlements        権利の集計と 1 人分（テスト用の行は既定で外す）
 *            gate__entitlement_grant   手当てを 1 行足す（source=manual・reason 必須）
 *            gate__entitlement_revoke  1 行外す（既定は手当ての行だけ）
 *          書く道具は既定が下見（preview: true）。書いたあとは必ずその人の権利の
 *          一覧を取り直して返す（「落ちた人が 0」だけで終えず、本当に書き換わったかも
 *          同じ回に出す）。個人のメールと呼び名は 5 つとも返さない。
 *          変えたのは src/tools-gate.ts（新設）と src/index.ts と src/version.ts のみ。
 *          設定の追加は無い（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v0.71.0（2026-09-06 開発部）：統括が人を待たずに答えられる読むだけの道具を 3 本足した
 *          （src/tools-inspect.ts を新設）。依頼書：
 *          https://www.notion.so/3d39c6c1c4398165a471d2ffc69174d7
 *            shr__billing     決済の実績 1 件ずつ（shr_billing_logs）＝可視化表の区間 2
 *            shr__contracts   しあらぼの契約の台帳と次の課金日の分布（shr_members → 2026-10-07 から member・member_subscription）＝区間 4・12
 *            logs__records    記録の 3 本（entitlement_logs / audit_logs / sync_run_logs）
 *                             ＝区間 3・14・15・18
 *          区間 2 について：依頼書には「Pay-kun は商品の一覧しか引けない」とだけあったが、
 *          決済の受け取り口（shr-webhook・指紋 72a16ce83ca8）の 116〜125 行目が
 *          決済 1 件ごとに shr_billing_logs へ金額まで書いていた。実物はすでにあり、
 *          読む口が無かっただけ。
 *          3 本の決まり：列名を決め打ちせず select=* で取り、返ってきた列の名前を
 *          columns_seen に入れて返す（これが「読む列」の正本になる）。名前に mail を
 *          含む列と通知の全文（payload / raw）は値を落とし、落としたことを
 *          columns_omitted に理由つきで出す。総数は Content-Range から取り、
 *          返した行数を総数として書かない。並べ替えの列も候補を順に試す。
 *          書く列は 3 本とも 0 個。
 *          変えたのは src/tools-inspect.ts（新設）と src/index.ts と src/version.ts のみ。
 *          設定の追加は無い（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v0.72.0（2026-09-06 開発部）：読むだけの道具を 2 本足し、1 本の不具合を直した
 *          （src/tools-inspect.ts に追記）。同じ依頼書の 2 回目。
 *            portal__state  誰がログインできる状態か（member の auth_uid）＋札を決める材料
 *                           （Supabase の entitlement_app_matrix / plan_entitlement_matrix と
 *                            Firestore の apps）＝可視化表の区間 8
 *            db__grants     処理を実行してよい許可の一覧＝区間 16
 *          区間 8 について：ポータルの置き場は非公開で読めないため、画面のコードからではなく
 *          表と Firestore を直に読む形にした。Firestore はデータベースの名前を決め打ちせず、
 *          先に一覧を引いてから読む。鍵は taskmaster.ts の getFirestoreToken を借りる
 *          （新しい設定は 0 個）。
 *          区間 16 について：実行の許可の一覧は PostgREST からは届かないので、
 *          データベース側に読み出し専用の list_routine_grants を 1 本置き、それを呼ぶ。
 *          置く文は依頼書に載せた。未設置のときは not_installed を返し、0 件と区別する。
 *          直した不具合：並べ替えの候補に started_at を足した。sync_run_logs だけ
 *          日時の列の名前が違い、番号順になって直近の行が取れていなかった。
 *          書く列は 5 本とも 0 個。設定と合言葉の追加は 0 個。
 * v0.77.0：portal__auth_users 追加（Firebase の利用者を認証の側から引く・読むだけ）。通行証を scope 付きで作る google-token.ts を新設。設定の追加は 0 個。依頼書：3d29c6c1c439812a8c7fe8eda81f4167
 * v0.78.0：/manabu/put-seminar 追加（合言葉つき・受け付けの処理から呼ぶ）。mn__put_seminar の中身を putSeminar として切り出し、道具と口の両方が同じ関数を呼ぶ形にした。設定の追加は 0 個。依頼書：3d39c6c1c4398187bd14f5a629e02b05
 * v0.79.0：/manabu/put-seminar の合言葉を口専用の MANABU_PUT_SEMINAR_SECRET にした（MCP_SERVER_SECRET では通らない）。受け付けの処理に MCP 全体の合言葉を渡さないため。設定の追加は 1 個。依頼書：3d39c6c1c4398187bd14f5a629e02b05
 * v0.80.0：content_sheet__add_plan_row 追加（コンテンツ管理シートに予定の行を 1 本足す。書くのは A・C・D・E だけ・媒体は X記事・Xポスト・note記事 だけ）。設定の追加は 0 個。依頼書：3d39c6c1c4398187bd14f5a629e02b05
 * v0.81.0：/diag の connectivity に記録くん・appdev-kun・consult-manager・AssetOS の 4 つを足した（住所は diag.ts の表に直接・GET で叩き 2xx だけを ok）。設定の追加は 0 個。依頼書：3d89c6c1c43981a58b63db7dca43cbb4
 * v0.82.0：/diag の 4 つの点検で、200 に加えて「返事が JSON であること」も見る（置き場が知らない道に画面の土台を 200 で返すため）。content_type も結果に載せる。設定の追加は 0 個。依頼書：3d89c6c1c43981a58b63db7dca43cbb4
 * v0.83.0：content_os__update_post に buffer_post_id を足した（文字列・null 可・渡さなければ既存の値を保つ）。受け口側は content-os の update-post.js を同じ便で直している。設定の追加は 0 個。依頼書：3db9c6c1c4398142a6eaceb304d4487b
 * v0.84.0（2026-09-22 開発部）：rumin_script__put_row 追加（るーみんの YouTube 台本台帳。撮影番号で行を探し「台本を開く」「状態」「決めてほしいこと」の 3 列だけを書く。無ければ末尾に 1 行足す。人が入れた状態を上書きするのは「先生確認待ち」にするときだけ）。src/tools-rumin-script.ts を新設。設定の追加は 1 個（RUMIN_SCRIPT_SHEET_ID）。
 * v0.85.0（2026-09-28 開発部）：gate__member_create 追加（新しい member の表に名前とメールだけの行を 1 行作る。決済を通らずに入る人の入口。旧の members には書かない・役と権利は書かない・既定は下見）。src/tools-gate.ts のみ。設定の追加は 0 個。依頼書：3d89c6c1c439810dba20e1b6add6a9e3
 * v0.86.0（2026-10-01 開発部）：sales_manager__list_unpaid と sales_manager__mark_paid 追加（指定した月の未入金を 1 行ずつ返す／契約と月を指定して入金済みにする。数え方と書き方は sales-manager 側の /api/sm-unpaid・/api/sm-mark-paid が持つ）。src/tools-sales-manager-payments.ts を新設。設定の追加は 0 個。
 * v0.87.0（2026-10-01 開発部）：sales_manager__get_revenue_summary と sales_manager__get_monthly_by_business が契約の停止（end_month_idx）を見るようにした。止めた月より後の未入金を未収から外し、見込にも入れない。判定は sales-manager の lib/salesRules.ts と同じ。src/tools-sales-manager.ts のみ。設定の追加は 0 個。
 * v0.88.0（2026-10-01 開発部）：sales_manager__mark_unpaid 追加（入金済みを未入金に戻す。mark_paid の逆。書き方は sales-manager 側の /api/sm-mark-unpaid が持つ）。src/tools-sales-manager-payments.ts のみ。設定の追加は 0 個。
 * v0.89.0（2026-10-01 開発部）：sales_manager__replace_monthly_revenue・sales_manager__list_payments・sales_manager__set_contract_status・sales_manager__set_payer_name 追加（sales-manager 側の /api/sm-replace-monthly・/api/sm-payments-month・/api/sm-contract-status・/api/sm-payer-name を呼ぶ）。src/tools-sales-manager-ledger.ts を新設。list_unpaid の説明に payer_name を足した。設定の追加は 0 個。
 * v0.90.0（2026-10-02 開発部）：TaskMaster のタスクを 1 本ずつの文書（users/{uid}/tm_tasks/{id}）へ移す変更に合わせた。taskmaster__ の 5 本は app_data/tm_layout の目印を見て、移した後は 1 本ずつの置き場を読み書きし、移す前は今までどおり配列 1 本を読み書きする。移している途中は書き込みを 503 で断る。update で status を渡したときは completed と doneAt もそろえる。毎日の控え（cron-backup）は移した後は tm_tasks を全部写す。src/taskmaster.ts・src/cron-backup.ts・src/version.ts。設定の追加は 0 個。
 * v0.91.0（2026-10-03 開発部）：rumin_plan__put_row 追加（るーみんの YouTube 企画・制作シート。タブとキー（列と値・1〜3 組）で行を探し、渡した列だけを書く。無ければ末尾に 1 行足す。人が書く列・式の列には書かない。採用・進行の状態は「先生確認待ち」「修正中」にするときだけ書く）。src/tools-rumin-plan.ts を新設。設定の追加は 1 個（RUMIN_PLAN_SHEET_ID）。
 * v0.92.0（2026-10-03 開発部）：rumin_plan__put_row の書いてよい「状態」に「シアニンレビュー待ち」を足した（台本の流れが 下書き中 → シアニンレビュー待ち → 先生確認待ち に変わったため）。src/tools-rumin-plan.ts・src/version.ts。設定の追加は 0 個。
 * v0.93.0（2026-10-03 開発部）：rumin_plan__put_row の書いてよいタブと守る列を、シートの作り直しに合わせて差し替えた（① ネタ帳・② 台本くらべ・③ 撮影〜公開・④ 公開テスト と 根拠｜・記録｜ のタブだけに書く。台本くらべの状態は 下書き中・シアニンレビュー待ち・先生に共有 だけ）。src/tools-rumin-plan.ts・src/version.ts。設定の追加は 0 個。
 * v0.94.0（2026-10-04 開発部）：コンサルマネージャーへの取り込み（JST 08:00）を runAndRecord で包み、記録 consult_intake を残すようにした。/diag の点検から Zeus の口と設定 5 つを外した（Zeus を畳む）。旧の rumin_script__put_row の登録を外した（ファイルは残す）。設定の追加は 0 個。
 * v0.98.0（2026-10-05 開発部）：github__open_pr に edits（探す文字列→置き換える文字列）を足した。長いファイルを丸ごと送らずに直せる。書いてよいリポジトリの既定に shia2n-mcp を足した。src/tools-github.ts・src/version.ts。設定の追加は 0 個。
 * v0.97.0（2026-10-05 開発部）：github__open_pr・github__pr_status 追加（開発部が claude/ の新しい枝に上げてプルリクを作る。結合は Naoki）。src/tools-github.ts・src/version.ts。設定の追加は 1 個（GITHUB_TOKEN・秘密の値）。書いてよいリポジトリは GITHUB_ALLOWED_REPOS（省略時は antoshia2n/content-os だけ）。
 * v1.0.0（2026-10-07 開発部）：shr__contracts を旧の shr_members から新しい表（member と member_subscription）を読む形へ作り直した。1 人 1 行で継続課金をぶら下げて返す。登録日は member.enrolled_at、解約日と課金の周期は member_subscription.canceled_at / billing_cycle。旧の 2 本を落とす行の 9 便の 2 番目。src/tools-inspect.ts・src/version.ts。設定の追加は 0 個。
 * v0.99.1（2026-10-06 開発部）：rumin_doc__replace_text の書いたあとの題名の確かめを Drive から読むようにした（Docs の読み直しは改名の直後に古い題名を返し、ok:false になっていた。本番で見た）。src/tools-rumin-doc.ts・src/version.ts。設定の追加は 0 個。
 * v0.99.0（2026-10-06 開発部）：rumin_doc__replace_text 追加（るーみんの YouTube 台本の Google ドキュメントを同じリンクのまま直す。探す文字がちょうど 1 か所の組だけを置き換え、1 組でも違えば書かない。題名も変えられる。書けるのは台本フォルダ直下で持ち主がフォルダと同じドキュメントだけ）。src/tools-rumin-doc.ts を新設。設定の追加は 0 個（台本フォルダを FIREBASE_SA_EMAIL へ編集者で共有・Google 側で Docs API を有効にする前提）。
 * v0.96.0（2026-10-05 開発部）：content_os__add_idea 追加（本文の無いネタを足す。ContentOS の /api/internal/add-idea を呼ぶ）。content_os__update_post に mm_url を足した。content_os__list_posts の状態に idea を足した。src/tools-content-os.ts・src/version.ts。設定の追加は 0 個。
 * v1.1.0（2026-10-07 開発部）：会員管理くんの画面を畳む（同日 Naoki 判断）のに合わせ、会員管理くんの受け口を経由していた 3 つを新しい表へ直接向けた。① 道具 members__search / get / update を member・member_alias・member_entitlement・member_subscription を直接読み書きする形に作り直した（tools-members.ts v2.0.0・権利の付け外しは gate__entitlement_* に寄せた）。② UTAGE の読者の取り込み（30 分ごと）と取り込み直しの口を、関数 sync_utage_readers_batch_v2 を直接呼ぶ形にした（utage-sync-db.ts 新設・cron-utage-polling.ts v2.2.0・handle-utage-backfill.ts v2.1.0・handle-utage-diag.ts v1.2.0）。③ 15・45 分の自動写像（handleAutoMappingCron）を止めた。旧の 2 本を落とす行の 9 便の 7 番目。設定の追加は 0 個。cron-auto-mapping.ts と members-client.ts はもう呼ばれていない（消すのは 9 便の 8 番目）。
 *   2026-10-07 21:55 追記：#33 の Merge で Cloudflare の組み立てが走らなかったので、この注記の 1 行だけのコミットで出し直した（動きの変更 0）。
 * v1.1.1（2026-10-08 開発部）：github__open_pr・github__pr_status の書いてよいリポジトリ（省略時の一覧）に antoshia2n/utage-alt-demo を足した（UTAGE の代わりのデモ 便2 以降の書く道）。src/tools-github.ts・src/version.ts。設定の追加は 0 個。
 * v1.1.2（2026-10-08 開発部）：github__open_pr・github__pr_status の書いてよいリポジトリに antoshia2n/shr-webhook を足した（テストモードの知らせを捨てる直しのため）。src/tools-github.ts・src/version.ts。設定の追加は 0 個。
 * v1.3.0（2026-10-09 開発部）：B（utage-alt-demo）の便 8f-2。タスクマスターの今日の分を B のホームへ渡す口 TaskmasterReader（読むだけ・外からは呼べない・同じアカウントの Worker からサービスの結びでだけ呼べる）。src/taskmaster-reader.ts を新設。設定の追加は 0 個（合言葉は要らない）。
 * v1.4.0（2026-10-10 開発部）：B の便 16a。UTAGE の読者を B が読む口 UtageReader（accounts・readers。読むだけ・サービスの結びでだけ呼べる・鍵は既存の UTAGE_API_KEY）。src/utage-reader.ts を新設。設定の追加は 0 個。今ある 30 分ごとの取り込みには触っていない。
 * v1.5.0（2026-10-10 開発部）：B の便 16b。mn__link_contents を新設（学ぶくんに今ある教材を写さずに別のプログラムの棚へ結ぶ。所属の表 mn_content_courses に足すだけ・dry_run あり・書く前と書いたあとの総数を返す）。設定の追加は 0 個。
 * v1.6.0（2026-10-10 開発部）：土台 6 番。db__impact を新設（表を 1 本変えたときに壊れるものを引く。データベースの中＝データベース側の読み出し専用の処理 list_table_dependents（sql/list_table_dependents.sql）・コードの中＝Systems の稼働中と開発中のリポジトリの固まりを読んで表の名前が出る行・見ていない先＝読めなかったリポジトリ）。src/tools-impact.ts・src/impact-core.ts。設定の追加は 0 個。健康の記録は OAUTH_KV の impact:last 1 行。
 * v1.6.1（2026-10-10 開発部）：db__impact の読む順を直した。公開のリポジトリ（codeload）を全部先に読み、読めなかった分にだけ鍵を使う。鍵で 404 が 2 本続き 1 本も読めていなければ残りは試さない。1.6.0 は非公開の 404 で上限 45 を使い切り、shia2n-mcp など後ろの公開を読まずに返していた。src/impact-core.ts の readInOrder・test/impact-order.test.ts。
 * v1.6.2（2026-10-10 開発部）：db__impact の読み替えの拾い方を直した。左の名前は表の名前の末尾と一致するもの（events: "b_events" の形）だけにした。1.6.1 は table: "member" という設定の鍵を読み替えと見て、shia2n-mcp で 'table' の行を 2 行多く拾っていた。src/impact-core.ts・test/impact.test.ts。
 * v1.6.3（2026-10-10 開発部）：db__impact が非公開のリポジトリを読む鍵を GITHUB_READ_TOKEN（読むだけ・全リポジトリ）に分けた。無ければ GITHUB_TOKEN で試す。/diag に有無を出す。設定の追加 1 個（Naoki が入れる）。
 * v1.6.4（2026-10-10 開発部）：db__impact の外への呼び出しの頭打ちを 45 から 120 に上げた（有料の枠・非公開 18 本を読み切るため）。src/tools-impact.ts の MAX_OUTBOUND だけ。
 * v1.7.0（2026-10-11 開発部）：github__open_pr を直した。① 上げたファイルごとに sha256 とバイト数を返す（手元の sha256sum と比べ、枝を取り直さずに一致を確かめるため）② add_to_branch: true で既にある claude/ の枝にコミットを 1 つ積み、開いているプルリクを返す（出したあとの直しを同じプルリクに足し、Merge を 1 回で済ませるため・強制の書き換えはしない）。計算は src/github-core.ts・試験は test/github-core.test.ts。設定の追加 0 個。
 * v1.8.0（2026-10-11 開発部）：把握くんの目標欄 2 本の夜の書き込み（JST 03:30・haaku_fill）の数え方を替えた（統括の判断）。着金＝当月の確定のうち X広告収益・メンシプ・しあらぼ新規・しあらぼ継続の合計（CW案件を外す）、しあらぼ＝売上管理の当月の契約の行のうちしあらぼ新規・継続の人数（しあらぼ管理の生徒数から替える）。当月は日本の時刻で決める。数え方は src/haaku-goal-count.ts・試験は test/haaku-goal-count.test.ts。手で 1 回動かす道具 haAku__fill_now を足した（記録は自動と同じ haaku_fill）。設定の追加 0 個。
 * v1.9.0（2026-10-11 開発部）：haAku に「取り組み」（2026 年の 13 の取り組み）を足した（依頼 https://www.notion.so/3f69c6c1c43981078ffddb4e003925ee）。置き場は戦略とは別の文書 os_initiatives_v1（統括 20:05 の判断）。書き込みは haAku__preview_management_changes / apply_management_changes の kind initiative（既存の承認の流れのまま・番号で特定・改訂のたびに版が上がり 2 版目から理由が要る）。結ぶマイルストーンと KPI は取り組みの側に ID で持つ（画面も書く文書に新しい欄を足さないため）。読む道具 haAku__get_initiatives（現在の版・過去の版と理由・逆引き）。書き込みの記録に取り組みを足した。中身は src/haaku-initiatives.ts・試験は test/haaku-initiatives.test.ts。設定の追加 0 個。
 * v1.9.1（2026-10-11 開発部）：taskmaster__census を足した（読むだけ・数だけ）。完了したタスクも含めて全部読み、完了の印と終わった日（doneAt）が残っているかを返す。haAku のホームの依頼 https://www.notion.so/3f69c6c1c43981b8bb09fa162e38da9b の手順 1 を実物で確かめるため。読み方は src/taskmaster-census.ts（あとでホームの計算も使う）・試験は test/taskmaster-census.test.ts。設定の追加 0 個。
 * v1.10.0（2026-10-12 開発部）：haAku のホーム（依頼 https://www.notion.so/3f69c6c1c43981b8bb09fa162e38da9b）。タスク → ステップの結びを haAku の側（os_task_links_v1）に持ち、承認なしで書く haAku__link_tasks（外した結びも記録）。読む道具 haAku__get_home（次はこれ・ここが詰まり・ステップと取り組みの行動と成果の率・期限の数）。毎週日曜 JST 23:30 に率を os_progress_weekly_v1 へ残す（記録 haaku_weekly・手で 1 回 haAku__snapshot_progress_now）。計算は src/haaku-home.ts・読み書きは src/haaku-home-store.ts・試験は test/haaku-home.test.ts。設定の追加 0 個。
 * v1.11.0（2026-10-12 開発部）：haAku のマイルストーンに「前を複数」と「承認つきの削除」を足した（依頼 https://www.notion.so/3f79c6c1c43981aba338e41655cd109d）。前の並びは新しい欄 dependsOnIds（配列）に持ち、古い dependsOn には 1 つ目を入れ続ける（haAku 本体の画面が読み続けるため）。読み方は src/haaku-deps.ts の 1 か所。get_home は前へたどれるマスが全部 100％ のときだけ動ける・後ろを止めている数は 1 マス 1 回。preview／apply に kind milestone_delete（id と理由）を足し、ほかの前・結ばれたタスク・戦略の参照・重点は断る。結んでいる取り組みから外して版を 1 つ上げ、消す前の中身はロードマップの aiChanges に残す。試験は test/haaku-deps.test.ts。設定の追加 0 個。
 * v1.12.0（2026-10-12 開発部）：haAku の取り組みの版に欄 taskmasterProjectId（組にする TaskMaster のプロジェクトの id・空可）を足した（依頼 https://www.notion.so/3f79c6c1c43981cba656d5738e6735c4）。書くのは haAku__preview_management_changes → 本人の承認 → apply の kind initiative だけ（省くと前の版のまま・空文字か null で外す）。TaskMaster に無い id・status が active でないもの・ほかの取り組みの現在の版と重なるもの（束を当て終えた形で確かめる）は断る。付けるときだけ app_data/projects を読む（書かない）。haAku__get_initiatives が taskmaster_project_id・taskmaster_project_name・project_links を返す。試験は test/haaku-initiative-project.test.ts。設定の追加 0 個。
 * v1.15.0（2026-10-13 開発部）：その日の記録（依頼 https://www.notion.so/3f89c6c1c43981308c9dc4e780af3f0d）。1 日 1 件を haAku の側 app_data/os_day_record_v1_YYYY-MM-DD に組む：日報（4 欄と KPI）・こなしたこと（doneAt がその日のタスク・プロジェクトとマスつき）・残ったこと（着手日か期限がその日以前でその日の終わりに未完了）・予定（os_calendar_private_v1 の非公開アドレスから、その日に重なる予定だけを届いた順に読む・src/ical-day.ts）・記録くん（Supabase の daily_logs と rule_checks を読むだけ・欄の名前は表の定義から毎回決める・src/kiroku-read.ts）。毎日 JST 0 時（UTC 15:00・失敗したときだけ 15:30 にもう一度）に前の日の分を組む（記録 haaku_day_record）。道具 haAku__get_day_records・haAku__build_day_record・kiroku__get_logs。taskmaster__update_task で完了にしたとき、終わった時刻を新しい欄 completedAt（日本時間の ISO）にも残す。設定の追加 0 個。
 * v1.16.0（2026-10-14 開発部）：LINE タスク秘書（依頼 https://www.notion.so/3f99c6c1c43981c0ae9ed73743991834・taskmaster PR #9 の作り直し）。受け口 POST /line/webhook（LINE の署名で守る・鍵 LINE_CHANNEL_SECRET と LINE_CHANNEL_ACCESS_TOKEN が無ければ 503 の眠った状態）。Naoki と Bot だけの秘書グループに転送された発言・画面の写真から Workers AI（結び AI・@cf/meta/llama-4-scout-17b-16e-instruct）が候補を最大 5 件取り出し、登録先は haAku の取り組みに結んだ TaskMaster のプロジェクトから選ぶ。カードの「登録」を押した分だけ taskmaster__add_task と同じ形で tm_tasks に入れる（候補の状態とタスクの作成は 1 回の commit）。処理するのは結んだグループと Naoki の番号が両方一致したときだけ、ほかのグループに招待されたら退出する。返事は reply（失敗したときだけ push）。原文は持たず、候補 7 日・受け取りの印 2 日で消す（毎日 JST 1:00・記録 line_inbox_cleanup）。道具 line_inbox__status・line_inbox__pair・line_inbox__unpair。taskmaster.ts の新しいタスクの形を buildNewTask・newTaskDocFields の 1 か所にした。
 * v1.16.1（2026-10-14 開発部）：LINE タスク秘書の直し（Naoki の実機 1 件目 14:02）。登録したタスクの期限は登録した日・グループは TaskMaster の「サイドクエスト」（app_data/groups の題名で引く）。依頼の中の締め切りは「先方の期限」としてメモへ。AI が依頼者（requester）も取り出す。カードに「メモを足す」（押してから 5 分以内の次の 1 通がその候補のメモ・登録済みならタスクのメモも書き直す）。転送された原文を候補に持ち、登録したタスクのメモに残す（Naoki の判断で 1.16.0 の「原文は残さない」を変えた。候補そのものは 7 日で消す）。
 * v1.16.2（2026-10-14 開発部）：LINE タスク秘書の点検（Naoki「秘書チャットまでは行けたけど、タスクマスターに入らない」）。受け取り 1 件ごとの道筋（決めた扱い・ボタン・候補の状態・置き場・サイドクエスト・書き込みの結果・返事）と失敗を line_inbox_log に残し（2 日で消す。LINE の番号は残さず一致したかだけ）、line_inbox__status に直近 10 件と候補 5 件・メモの待ちを出す。途中で失敗したら黙らずに「うまくいきませんでした（理由）」と返す。
 * v1.16.3（2026-10-14 開発部）：LINE タスク秘書の登録先の時間帯を、Naoki の実物の名前「Side Quest」で引く（「サイドクエスト」も受ける。大文字小文字・空白の違いは同じとみなす）。1.16.1〜1.16.2 は名前が合わず時間帯が「なし」で入っていた。line_inbox__status の side_group は見つかった時間帯の id と名前を返す。
 * v1.17.0（2026-10-14 開発部）：TaskMaster のタスクに「マイルストーン」の選び欄（依頼 https://www.notion.so/3f99c6c1c43981a3898fdd4d436535fa）。受け口 GET/POST /haaku/task-links（haaku-task-link-http.ts・TaskMaster の住所から開いた画面で Naoki 本人の Firebase ログインのときだけ）。書くのは道具 haAku__link_tasks と同じ 1 本（tools-haaku-home.ts の linkAndCopyDeadlines：結ぶ → 続けて期限と着手日を写す）。記録の行に by: "taskmaster" を足せるようにした。linkTasks の「そのタスクがあるか」は名指しのタスクだけを id で読む形にした（それまでは 1 回ごとに全部・2026-10-14 実測 1,801 件を読んでいた）。id で読む口は taskmaster-by-id.ts へ移して期限の写しと共有。設定の追加 0 個。
 * v1.18.0（2026-10-15 開発部）：TaskMaster のマイルストーンの選び欄の改訂（依頼 https://www.notion.so/3f99c6c1c43981a3898fdd4d436535fa の 2026-10-15 改訂）。受け口 GET /haaku/task-links のマイルストーンに phase_month（フェーズの月・例 "10月"）を足した。月は os_roadmap_v1 の phases の開始日、無ければ期限から取り、マイルストーンの phaseId で引く（haaku-home-store.ts の phaseMonthsOf）。読む文書は 3 本のまま。設定の追加 0 個。
 * v1.19.0（2026-10-16 開発部）：haAku のフェーズの記録を読む口（依頼 https://www.notion.so/3fa9c6c1c43981158846cae87a3221d0）。haAku__get_management_overview の roadmap.phases に、os_roadmap_v1 の phases を件数 count と 1 件ずつ（id・title・purpose・start_date・due_date・project_id・order・milestones_total・milestones_achieved）で返す。欄が無ければ 0 件、並びでない・id か題名が無い・id が重なるときは 0 件と区別して止める。マイルストーンに phase_id。読むのは既にある os_roadmap_v1 の 1 文書だけで、書く道具は足していない（書くのは preview／apply の kind phase のまま）。試験は test/haaku-plan-summary.test.ts。設定の追加 0 個。
 * v1.20.0（2026-10-16 開発部）：haAku の小さい 2 つ（依頼 https://www.notion.so/3f89c6c1c4398115afa7e01e5b5eeca3）。①get_home の deadlines に excluding_routine（ホームの今週の予定と同じく、TaskMaster の時間帯 app_data/groups の題名が routine のタスクを除いた open_total・due_by_today_open・next_week.count と routine_open・routine_groups）。今の欄はそのまま。時間帯を読めなくてもホームは止めず、数を null で返す。②get_management_overview の next_milestone を、本人が選んだマスが無いとき今期（期限が今期の月）の未達成から選ぶ（前のマスが全部達成のものを先に・期限が近い順）。今期に無いときだけ前の選び方。③haaku_weekly は直していない（日曜 JST 23:30 だけ動く作りで、10/12 に入ってから日曜がまだ来ていない。初回は 10/18）。試験は test/haaku-home.test.ts と test/haaku-plan-summary.test.ts。設定の追加 0 個。
 * v1.21.0（2026-10-18 開発部）：思考整理くん（mindmap.shia2n.jp）の道具 5 本（AI 連携の段階 A・Naoki「OK」12:51）。mindmap__list_maps・mindmap__get_map（箇条書きの文字・各行に {id}）・mindmap__list_ai_requests（「AI への指示」が残る枝を全マップから）・mindmap__add_branches（子の枝を足すだけ・足した枝に by: "ai"・足し先の指示を消す）・mindmap__mark_done。読み書きは Supabase の mm_maps と mm_settings を Naoki の user_id だけに絞る。書くのは版（rev）が読んだときと同じ行だけ、最後の保存から 3 分以内のマップには force が無ければ書かない（画面で書いている最中とぶつけないため）。中身は src/tools-mindmap.ts と src/mindmap-core.ts・試験は test/mindmap-core.test.ts。設定の追加 0 個（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v1.22.0（2026-10-20 開発部）：sozai__put_row 追加（ドライブの「素材」フォルダの表「素材の一覧」に、毎朝の振り分けが 1 件 1 行で足す。足すだけ・同じ住所は足さない・種類 5 つと使う場面 5 語だけ・数字は実績だけ・掲載の許可は生徒の声だけで空なら未確認）。src/sozai-core.ts と src/tools-sozai.ts を新設・試験は test/sozai-core.test.ts。設定の追加 0 個（表は機械用の身分に共有された「素材の一覧」を名前で探す。SOZAI_SHEET_ID は任意）。Google 側は Sheets API と Drive API（どちらも有効化済み）。
 * v1.67.0（2026-10-20 開発部）：sozai__look 追加（受け箱の画面写真を画像そのままで返す・読むだけ。Google ドライブの道具の read_file_content は画像の文字しか返さず、10/20 の試しで 4 枚中 3 枚が空だったため。機械用の身分に閲覧者で共有した受け箱だけ見える）。中身は src/sozai-core.ts（checkLook・toBase64）と src/tools-sozai.ts。設定の追加 0 個。
 * v1.24.0（2026-10-21 開発部）：案件くん（anken.shia2n.jp）の道具 4 本（案件くん 1便目の段 5「AI 連動」）。anken__list_cases・anken__get_home（要約・状態・次の MTG・プロジェクト・やること・決定・記録）・anken__search（言葉か日付で記録を探す）・anken__add_candidates（候補箱に足すだけ・origin "mcp"・同じ名前は足さない・TaskMaster へ入れるか外すかは Naoki が画面で決める）。読み書きは Supabase の ak_ の表を Naoki の user_id だけに絞る。中身は src/tools-anken.ts。設定の追加 0 個（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v1.25.0（2026-10-21 開発部）：案件くんの道具を 7 本足した（Naoki「API は今は使わない・取り込みとセッティングはそっちで」20:21）。アプリの AI の口（Claude API）の代わりに、Claude のチャットや予約した仕事が読んで書く。anken__setup_case（案件を作る・TaskMaster のプロジェクトとつなぐ）・anken__import_text・anken__import_doc（議事録の Google ドキュメントをサーバーが直接読む・既定は 90 日前から）・anken__ai_next_days → anken__ai_record_days（段 1：日ごとの要約と出来事）・anken__ai_case_context → anken__ai_update_case（段 2：5 つの分け・プロジェクト・要約・次の MTG）。書く決まりはアプリの worker/ai.js と同じ。取り込みの芯は src/anken-core.ts（anken の src/core/parse.js の写し）・試験は test/anken-core.test.ts。設定の追加 0 個。
 * v1.26.0（2026-10-21 開発部・レビューの直し）：案件くんの取り込みの芯を anken の parse.js と同じに写し直した（知らせの行・目次の時刻・ミーティング ID・名前だけの行・ラベルの無いメールアドレスと電話番号の伏せ字）。anken__ai_update_case：議事録は該当行ごとにやること・決定を分ける（origin_quote・quote）／AI の決定は出し直しで直し・消す／根拠は 5 つまで。anken__replace_days 追加（ある期間の発言を入れ直して読み直しに戻す）。設定の追加 0 個。
 * v1.27.0（2026-10-22 開発部・案件くんの拾い方の直し）：1便目の止め時（「報告がまだ」24 件中 20 件が「もう済んだ」）を受けた統括の壁打ち・Naoki 確定。過去の分は推測しない：やることの候補は起点の発言が拾い始めの日（2026-10-22 と案件を作った日の遅いほう）以降のものだけ・それより前の候補は自動で下げない。「報告がまだ」（report）を無くし「やる」へ（残りは ai_update_case で移す）。期限の無い do・ask・wait は次の定例の日を仮の期限にし、議題に載せる。数は やる（TaskMaster の未完了）／確かめる／相手待ち／候補箱。get_home は TaskMaster で完了したタスクにつながる登録済みを「済み」として見せる。表・列の追加 0・設定の追加 0 個。
 * v1.28.0（2026-10-22 開発部・伏せ字の抜け）：おかぜりの履歴・議事録で見つかった抜けを塞いだ（anken の parse.js と同じに写し直し）。「ID」「PASS」だけの行の下（空行は 2 行まで飛ばす）・「pass 値」の形・Stripe などの API の鍵・ID の話の直後に 1 語だけ送った値を伏せる。取り込みと入れ直しは発言の並びごとに伏せる（maskMessages）。" で始まり同じ行で閉じる発言が、後ろを全部飲み込んでいた取りこぼしも直した。設定の追加 0 個。
 * v1.28.1（2026-10-22 開発部・名前の推定）：LINE のグループ履歴で「名前 @All 本文」の @All 以降を名前に含めていた。@ で始まる語の手前で止める（anken の parse.js と同じ）。設定の追加 0 個。
 * v1.29.0（2026-10-22 開発部・案件のタブの直し）：案件くんに「予定」（クライアントの期間・日。ak_cases.periods）と「リンクの名称」（ak_cases.link_names）を足した。anken__ai_update_case に periods（AI が拾った予定。Naoki が足した・消したものは残す）、anken__ai_case_context に今の予定、anken__get_home に予定。anken__links（記録に出てきたリンクと名称）・anken__name_links（リンクに名称を付ける）を追加。列は作業 24 で足す。設定の追加 0 個。
 * v1.30.0（2026-10-22 開発部・案件チャットの作業台）：anken__log_work を追加（案件ごとの Claude のチャットが作業の終わりに「対応記録」を書く。時系列の記録「対応記録」の発言として入り、検索・日ごとの流れ・AI の読み取りに乗る。表は増やさない）。anken__get_home に「直近の対応記録」。日ごとの読み取りの決まりに「対応記録は自分の作業＝report」を足した。設定の追加 0 個。
 * v1.31.0（2026-10-22 開発部・GPT の入口）：案件くんだけの入口 /anken/mcp を足した（ChatGPT のプロジェクトをつなぐため）。出す道具は anken__list_cases・get_home・search・links・add_candidates・log_work・name_links の 7 本だけ。認証は /mcp と同じ。設定の追加 0 個。
 * v1.32.0（2026-10-22 開発部・定期と並び）：taskmaster__add_task・update_task に繰り返し（repeat）を足し、繰り返しタスクを済みにしたら TaskMaster の画面と同じく次の回を作る。案件くんのホームの返事を「単発（Naoki が並べた順）」と「定期（次の日の順）」に分け、数の「やる」から定期を外した。anken__add_period・anken__remove_period（予定を 1 件ずつ）を追加し、GPT の入口にも出した。議事録の読み取りで今日より先の日付を見出しにしない。「最後のやりとり」は今日より先の日を数えない。設定の追加 0 個。
 * v1.43.0（2026-10-25 開発部・週間レポートの口 便 2）：mindmap__activity 追加。思考整理くんで期間（最大 31 日）の日ごと・マップごとに足した枝・直した枝・消した枝を数える。読むだけ。枝に時刻が無いので、毎朝の控え（保管庫 backup/日付/supabase/mm_maps.json）を隣の日と比べ、今日（と今朝の控えがまだ無いときの昨日）は今の中身と比べる。控えの有無と時刻を日ごとに返し、控えが無い日は数えずに理由を返す。中身は src/mindmap-activity.ts（計算だけ）と src/tools-mindmap.ts、試験は test/mindmap-activity.test.ts。依頼 https://app.notion.com/p/4049c6c1c439810e9935de14c976bf39。設定の追加 0 個（BACKUP_BUCKET は既存）。
 * v1.44.0（2026-10-25 開発部・決済受け口 便 1）：B（マーケくん）が定期の課金が通った月を売上管理で入金済みにする口 SalesWriter（markPaid だけ・サービスの結びでだけ呼べる・外からは呼べない）。道具 sales_manager__mark_paid と同じ sales-manager の入口 POST /api/sm-mark-paid を呼ぶだけで、書き方は持たない。断られたときも投げずに理由を返す。src/sales-writer.ts（口）と src/sales-writer-core.ts（引数の確かめ）、試験は test/sales-writer.test.ts。依頼 https://app.notion.com/p/4049c6c1c439812595c5d1f0975e6dcb。設定の追加 0 個（合言葉は既存の SALES_MANAGER_INTERNAL_SECRET と Access の合言葉）。
 * v1.46.0（2026-10-26 開発部・TaskMaster のテンプレ）：taskmaster__list_templates（TaskMaster の app_data/templates を読むだけ・進め方は頭の 300 字）を足し、taskmaster__add_task に template_id を足した。付けると画面の「テンプレで足す」と同じ中身（重要度・まっさらのチェック・リンク・進め方の写し・templateId。重要度・時間帯・プロジェクトは指定が無いときだけテンプレのもの）で入る。見つからなければ足さずに 400。繰り返しのテンプレ付きタスクを済みにしたときの次の回はメモを空にする（画面と同じ）。中身は src/taskmaster.ts（readTemplates・templateSummary・withTemplate）、試験は test/taskmaster-templates.test.ts。設定の追加 0 個。
 * v1.47.0（2026-10-26 開発部・X攻略くん 1便目）：xbunseki__get_week と xbunseki__get_account の相手ごとの欄を、画面の書く窓の 3 段（施策の特徴・分析・仮説）の名前で返すようにした。施策の特徴は memo、無い回は層ごとに書いた分を「層の名前：文」で並べる（xbunseki-core の featOf）。分析は ana、仮説は use_text。層ごとに書いた分は「層ごとに書いた分」として添える。道具の名前は変えていない。試験は test/xbunseki-core.test.ts。設定の追加 0 個。
 * v1.49.0（2026-10-26 開発部・X攻略くん 3便目）：xbunseki__get_strategy が月の方針と月の KPI（xa_months・作業 36）を、xbunseki__get_week が今週の計画（打ち手の計画のうちその週のもの）と今週の KPI（xa_weeks.kpi）を返すようにした。打ち手に振り返り（続ける・直す・やめる）を添える。表や列がまだ無いときは出さない。設定の追加 0 個。
 * v1.50.0（2026-10-26 開発部・X攻略くん 4便目）：X攻略くんの画面から TaskMaster へタスクを送る受け口 GET/POST /xkoryaku/tasks（xkoryaku-task-http.ts・X攻略くんの住所から開いた画面で Naoki 本人の Firebase ログインのときだけ）。GET は送り先に選べるプロジェクト（active）と、名指しのタスクの今（済み・廃案・消えた。id で読むだけ）。POST は { title, projectId, deadline } を taskmaster__add_task と同じ 1 本で入れる。xbunseki__get_week の今週の計画などに、参考ポスト（スワイプくん）と TaskMaster へ送ったタスクを添える。設定の追加 0 個。
 * v1.105.0（2026-11-15 開発部・レシピの便 1・Naoki OK 20:03）：レシピ（スキルの組み合わせ・正本 shia2n-skills の recipes/<名前>/RECIPE.md）を読む recipes__list と recipes__get。recipes__get はレシピが固定したコミットの SKILL.md を全部まとめて返す（スキルを直してもレシピの中身は動かない）。skills__get に ref（40 桁のコミット）を足し、固定した版の別ファイルも読めるようにした。Claude の入口と GPT の入口 /content/mcp の両方（registerSkillsTools が両方に出ている）。計算は src/skills-core.ts の parseRecipeHead・recipeFolders、試験は test/recipes.test.ts。設定の追加 0 個。
 * v1.130.0（2026-11-22 開発部・ブレインくん 便B・Naoki OK 08:25）：ブレインくん（brain.shia2n.jp）の道具 3 本を足した。brain__read（ノート 1 件・種類・用途・本文・リンク・つながっているもの・意味のつながり）・brain__search（メモ・キーワード・パターン・アイデア・ネタの横断検索・種類で絞る）・brain__tidy（キーワード・パターンの重複と表記ゆれの候補）。どれも読むだけで、読むのは MCP_DEFAULT_USER_ID の行だけ。抜き出し・組み合わせの提案・評価はしない（Naoki の決め 11/21）。中身は src/brain-core.ts・src/tools-brain.ts、試験は test/brain-core.test.ts。新しい鍵は 0 個。
 * v1.150.0（2026-11-23 開発部・Naoki OK 17:57）：TaskMaster の「先延ばし」に合わせた。taskmaster__list_tasks が先延ばしの回数（postponed）と直近 10 回の履歴（postpones）を返す。繰り返しの次の回は、先延ばしする前の日付（repeatFrom）から数え、ずらした日より後にする（画面の nextRepeatDates と同じ）。次の回に先延ばしの記録を持ち越さない。
 * v1.149.0（2026-11-23 開発部・Naoki OK 17:04）：マネージャーくんの 15・45 分ごとの TaskMaster の写し（syncFromTaskmaster）を、結んだタスクだけ id で読む形に。それまでは毎回未完了のタスクを全部（193 件）読み、1 日約 9,300 回。同じ日の 16 時台に Firestore の無料枠（1 日 5 万回の読み）を使い切り、ログインと TaskMaster が止まった。
 * v1.152.0（2026-11-27 開発部・ブレインくん AI の候補 2便目・Naoki OK 12:57）：brain__suggest（Claude がノートを読んで出したキーワード・パターン・タスクの候補をブレインくんの「AI の候補」br_ai に入れる。ノートは作らない。候補箱に同じ種類・同じ題がある（捨てたものも含む）・同じ題のノートがあるものは入れない）と brain__send_tasks（Naoki が画面で「TaskMaster へ入れる」を押したタスクを TaskMaster へ送り、送った印 sent を付ける。元のノートへのリンクつき）を足した。11/21 の「AI の抜き出しはしない」は「候補を出すだけで、決めるのは Naoki」に置き換え。計算は src/brain-core.ts の planSuggestions、試験は test/brain-core.test.ts。表 br_ai は brain-kun の schema.sql（PR #9）。新しい鍵は 0 個。
 * v1.163.0（2026-12-04 開発部・統括の依頼「思考整理くんで流れ図と付箋を描けるようにする（Whimsical 解約のため）」台帳 #220・作る前の 1 枚に Naoki「OK」20:51）：mindmap__put_diagram（図の書き方の文章か JSON で、マップの中心の枝の dg に図を書く・書き直す。Naoki が画面で動かした場所と直した字は残す）と mindmap__get_diagram（同じ書き方で読む）。図は思考整理くんの「図」の面（antoshia2n/mindmap #69）で描く。決め方は src/mindmap-diagram.ts（画面の src/lib/diagram-data.js と同じ決まり）、試験は test/mindmap-diagram.test.ts（見本の図 test/fixtures/diagram-video-flow.txt）。bodyOf（探す字）に図の字を入れた。版 rev と 3 分の決まりは枝を足す道具と同じ。設定の追加 0 個。
 * v1.164.0（2026-12-04 開発部・作る前の 1 枚「マップと図の共存」に Naoki「OK」21:27・台帳 #223）：図の矢印の端に枝を指せるようにした（書き方「枝:枝の id」・形は n:枝の id）。mindmap__put_diagram は無い枝への矢印を飛ばして知らせ、枝とつないだ矢印の数を返す。mindmap__get_diagram は つないだ枝（id と枝の字）を返す。枝どうしの矢印は書かない（マップの線がある）。画面は思考整理くんの「図」の面を無くし、マップの面の枝の右に図を描く（antoshia2n/mindmap の便 2）。決め方は src/mindmap-diagram.ts の nodeRef・dropMissingBranches（画面の lib/diagram-data.js の nodeRef と同じ決まり）。設定の追加 0 個。
 * v1.164.1（2026-12-04 開発部・台帳 #223・便 2 の確かめで見つけた外し）：mindmap__put_diagram の書き直しで、get_diagram が返した字（Naoki が直した字）をそのまま渡すと「上書きした」扱いになり、直した印 ed と直す前の字 t0 が消えていた（字そのものは同じ）。前の Claude の字 t0 と同じときに加え、Naoki の字 t と同じときも残すようにした。道具の説明どおりの動きに合わせた直し。
 * v1.162.0（2026-12-04 開発部・作る前の 1 枚に Naoki「良い」15:00）：voice__speak の engine に gemini38（Gemini 3.8 Flash TTS）。呼び先は Agent Platform の generateContent（aiplatform.googleapis.com/v1/projects/<鍵のプロジェクト>/locations/global/publishers/google/models/gemini-3.8-flash-tts）。同じ鍵（FIREBASE_SA・Agent Platform ユーザー）。話し方は speechMetadata.style、声は speechConfig.voiceConfig.voice（省略時 Enceladus）。速さの欄は無いので speed は効かない。声の名前に _ を許す（声の書庫の番号のため）。プロジェクトは鍵の住所から取る（projectOf）。試験は test/voice-core.test.ts。設定の追加 0 個。
 * v1.161.0（2026-12-04 開発部・X・note 担当の続きの依頼・Naoki の感想「もっと低めで賢そうな声とトーンで。もっと抑揚が欲しい。まだまだ AI っぽい」→ 作る前の 1 枚に Naoki「OK」12:35）：voice__speak に engine（chirp＝今まで・省略時／gemini＝Gemini 2.5 Pro TTS）と style（話し方の指示・gemini のときだけ input.prompt へ）。どちらも同じ texttospeech.googleapis.com と同じ鍵（FIREBASE_SA）。gemini は呼ぶ鍵に Vertex AI ユーザーの役割が要る（Naoki の手）。無料枠は無く 1 分で約 2 円の見込み。返す形は同じ（話し方 を足しただけ）。頭の無い音が返っても WAV の頭を付ける（ensureWav）。VOICE_ENGINE の古い値 google は chirp として通す。試験は test/voice-core.test.ts。設定の追加 0 個。
 * v1.160.0（2026-12-04 開発部・統括の依頼「声を作る道具」台帳 #211・作る前の 1 枚に Naoki「OK」11:38・届く道に「足した」11:42）：voice__speak（台本の 1 文から声を作り、1 時間で切れる住所 https://voice.shia2n.jp/v/… と長さ（秒）を返す。音声はチャットへ流さない）。中身は Google Cloud Text-to-Speech の Chirp 3 HD（ja-JP・LINEAR16 の WAV・既存の FIREBASE_SA の鍵）。中身は voice.ts の ENGINES の 1 か所で、VOICE_ENGINE で替えられる（Gemini TTS・ElevenLabs はそこへ足す）。声は BACKUP_BUCKET の voice/ に置き、24 時間より古い声は次に作るときに消す。住所の署名は MCP_SERVER_SECRET の HMAC。voice.shia2n.jp では声の住所のほかは何も返さない（claude.ai の作業場の出口に足した宛先がこれだけのため）。一覧には出さず奥の口から。計算は src/voice-core.ts、試験は test/voice-core.test.ts。設定の追加：wrangler の routes に voice.shia2n.jp 1 つ（鍵は増えない）。Google Cloud で Text-to-Speech を有効にするのは Naoki の手。
 * v1.159.0（2026-12-04 開発部・統括の依頼 台帳 #205）：taskmaster__save_template を足した。TaskMaster のテンプレ（app_data/templates）を Claude から作る・上書きする（id を渡せば上書き・渡した欄だけ置き換え・subtasks は丸ごと）。消す道具は作らない（消すのは画面で）。新しい行は画面の makeTemplate と同じ欄をそろえ、同じ名前があれば作らずにその id を返す。時間帯（app_data/groups・先延ばしは除く）とプロジェクトは実在を確かめる。書くのは value の 1 欄だけで、読んだ時のままの文書（updateTime）にだけ書き、画面が同時に保存していたら読み直す（3 回まで）。触らない行と欄は読んだ Firestore の値のまま書き戻す。画面は行ごとの差分を最新の読み直しに混ぜて保存し onSnapshot で見張るので、外から足した行は画面に出て、画面の保存で消えない（taskmaster の src/sync/firestore.js saveRows・useAppData.js を読んで確かめた）。中身は src/taskmaster-template-save.ts、口は src/tools-taskmaster.ts、試験は test/taskmaster-template-save.test.ts。設定の追加 0 個。
 * v1.158.1（2026-12-03 開発部・v1.158.0 の直し）：一覧から外した道具も、名前で直接呼べば今までどおり動くようにした。1.158.0 は SDK の disable を使い、前の一覧を覚えたままのチャット（Claude の連携は一覧を覚えて使い回す）や、道具の名前を書いた予約タスクが直接呼ぶと「Tool … disabled」で断られていた（本番で recipes__list を直接呼んで確かめた）。disable をやめ、道具の一覧（tools/list）の返事から奥の道具を外す形にした。中身は src/tools-more.ts、試験は test/more-tools.test.ts。設定の追加 0 個。
 * v1.158.0（2026-12-03 開発部・統括の依頼 台帳 #191・作る前の 1 枚に Naoki「OK」11:11）：奥の口。Claude の入口（/mcp）の道具の一覧を、毎日使う ai_log・manager・haAku・taskmaster・content_os・github と奥の口 more__find・more__call だけにした（238 本 → 63 本）。ほかの道具は登録したまま一覧に出さない印（SDK の disable）を付け、more__find（言葉・アプリ・名前で絞って説明と引数を返す・3 本以下なら全文）と more__call（名前と引数で呼ぶ・引数の確かめと実行は SDK の本物の処理）から使う。道具の中身・名前・GPT の入口は変えていない。背景：新しいチャットは道具の一覧をやりとりのたびに読み直し、コンテンツ担当の実測で使った量の 69% がその読み直しだった。計算は src/more-core.ts、口は src/tools-more.ts、試験は test/more-core.test.ts と test/more-tools.test.ts。設定の追加 0 個。
 * v1.157.0（2026-12-02 開発部・Naoki「進めて」15:45）：マネージャーくんの自動の片づけ。15・45 分の枠で、14 日触っていない寝かせ中のチャットを閉じる（auto_closed_at の印・触るか AI が答え始めると進行中へ戻る）、中のチャットが全部閉じた作業を完了にする（タブを保存した作業・受け箱・改善係は除く・TaskMaster のタスクも完了に・auto_closed_at の印）。自動で完了にした作業は、中のチャットが戻ると作業も進行中へ戻す（タスクも未完了へ）。状態を手で決め直したら印は消す。中身は manager-core の CLOSE_AFTER_MS・workIdle（試験は test/manager-core.test.ts）と manager-store の closeLongAsleep・completeIdleWorks・wakeChat。Supabase は manager_kun_auto_tidy（mk_chats・mk_works に auto_closed_at）。設定の追加 0 個。
 * v1.156.1（2026-12-02 開発部・Naoki「一旦止めるとかの判断はどうしたら」15:35）：「決める」の行に 寝かせる・閉じる のボタン（その場で状態を変え、6 秒は元に戻せる。判断待ちなら TaskMaster の「判断：」も済みに）。読み口は今までの POST update。設定の追加 0 個。
 * v1.156.0（2026-12-02 開発部・Naoki「理想と作業効率の目線で最適化」→ 作る前の 1 枚に OK 15:22）：マネージャーくんの最初の画面を「決める」に（本体・パネルとも。判断待ちと 24 時間以内に返事が来たチャットだけ・待たせている長い順・48 時間超えは赤・「開く」でそのチャットへ）。読み口 GET /manager/api/decide（manager-core の decideRows・試験は test/manager-core.test.ts）。manager__waiting に 48時間を超えた判断待ち と 返事に書くこと（統括が朝いちばんに Naoki へ知らせる）。「Naoki の番（返事待ち）」の印をやめた。使っていない仕組みを画面から畳む：保存済みの「統括に整理を依頼」、作業の型の札、依頼の無い作業の「評価・任せる段階・依頼」（コードとデータは残す）。チャット 1 本だけでタブの無い作業は、押すとそのチャットが開く。不具合：作業の状態を変えたら closed_at もそろえる（updateWork・manager-folders）、作業の一覧を読み込む前に「作業はまだありません」と出ていた、作業の画面の TaskMaster のタスクから「判断：」「【待ち」を外した。設定の追加 0 個。
 * v1.155.1（2026-12-02 開発部・Naoki「保存した作業が 0 タブで保存される」・直す案に OK 15:09）：パネルの「保存済み」に、タブを保存していない作業（チャットが manager__work で立てただけのもの）を出さない（manager-page の savedHtml）。findOrCreateWork を全部の分野から同じ名前で探す形にし、別の分野のチャットが同じ名前の作業をもう 1 つ作って片方が 0 タブで残るのを止めた（同じ分野のものを先に使う）。
 * v1.155.0（2026-12-01 開発部・統括の依頼書「スライド制作 便②：お手本くんとマーケくんの実績の棚をつなぐ」・作る前の 1 枚に Naoki OK 15:41）：マーケくんの実績・メディアの画像を返す窓口（読むだけ・src/marke-assets.ts）。同じ Supabase の b_results・b_media を読み、画像はマーケくんの R2（結び MARKE_BUCKET）から。素材の住所 /slides/marke/<r|m>/<id>/<sig> は期限なしで、開くたびに実績の載せてよい範囲（name／anon）を見る。見るだけの住所 /slides/marke/v/… は 1 時間。/slides/pick は from=result・media で画像つきの候補を返し、op=results でお手本くんの「実績」に全部の行を返す（お手本くんの住所からも受ける・Naoki 本人だけ・棚への追加は思考整理くんからだけ）。okMaterialUrl が素材の住所を受ける。Dropbox のスクショの仕分け shots__look（1 回きりの住所を読み AI が 実績／お手本／使わない）と shots__keep（お手本をお手本くんへ）・src/tools-shots.ts。試験は test/marke-assets.test.ts・test/shots.test.ts。設定の追加：wrangler の r2_buckets に MARKE_BUCKET 1 つ（鍵は増えない）。
 * v1.154.0（2026-12-01 開発部・統括の依頼書「スライド制作の便①：思考整理くんで1枚の指定」12:19・作る前の 1 枚とデモ5に Naoki OK 13:30）：思考整理くんの枝の「1 枚の指定」（印 1 本＝1 枚・役割 7 つ・図の型 17＋構図の棚・AI の指示・素材 8 種・中心のトーン）を読む。mindmap__get_map に 1枚の指定（番号つき）とトーン、各行の下に「1枚の指定」。slides__put_plan は印があるとき枚数・並び・役割・図の型が印と合わなければ入れずに直すところを返し、印の素材の画像（お手本くん・思考整理くん・過去のスライド）を自動で素材へ。役割に 開始前の画面・目次・章の表紙・次回の告知、台本に fig（図の型）・sub（数字のグラフの比べ方）・bar（進み具合の帯）。slides__start は tone_id が無ければマップの中央のトーン。構図の棚（KV slide_layouts_v1）と slides__list_layouts・slides__save_layout。受け口 /slides/pick（思考整理くんの住所から・Naoki 本人の Firebase ログインのときだけ）：棚の一覧・素材の候補（お手本くん・思考整理くん・過去のスライド・コンテンツくんのポスト・マーケくんの実績〈載せてよい行だけ〉とメディア）・棚に見本で足す。スキル v2.7（1 枚の指定と図の型 17）。古い形（種類・参考・デザイン）は読むときに新しい形へ直す。中身は src/slide-spec.ts・src/slides-pick-http.ts・src/slides.ts、試験は test/slide-spec.test.ts。設定の追加 0 個。マーケくんの画像はまだ素材に入らない（マーケくん側に画像を渡す口が要る）。
 * v1.153.1（2026-11-30 午後 開発部・統括の依頼 台帳 #138）：taskmaster__update_task の sub_ops を JSON の文字でも受け取る（sub_ops_json か、sub_ops に文字で届いたとき・haAku の changes_json と同じ）。統括の確かめで、つなぎ直していないチャットから配列が文字で届き expected array, received string で止まったため。読めない・配列でない・51 件以上は何も書かずに返す。計算は src/taskmaster-subs.ts の parseSubOpsJson、試験は test/taskmaster-subops.test.ts。設定の追加 0 個。
 * v1.153.0（2026-11-30 開発部・統括の依頼 台帳 #138・Naoki「30字で OK」12:34）：TaskMaster の道具 3 点。① taskmaster__add_task と update_task に notes（画面のメモのタブと同じ欄 notes）。update_task は notes で置き換え・notes_add で末尾に足す（同時は止める）。② update_task に sub_ops（サブタスクを id で 足す add・名前 rename・消す remove・別のタスクへ移す move）。決まらないものが 1 つでもあれば何も書かない。番号（#n）は直す前の並びで数える。移すときは元と先を Firestore の commit 1 回で、読んだ時のままの文書（updateTime）にだけ書く（片方だけ書かれて二重・消えるのを防ぐ・画面で同時に直されていたら 409）。済みの印・見積もり・メモを持っていく。subtask_est は sub_ops のあとの並びに当たる。sub_ops は 1 本ずつの置き場（v2）だけ。③ 題名は 30 字まで（全角も半角も 1 字・前後の空白は数えない）。超えたら道具の側で書かずに title too long を返す。title を渡さない更新は数えない。道具を通らない足し方（LINE の取り込み・ブレインくん・マネージャーくん・マーケくん・X攻略くん・セミナー・HTTP の口）と、別のリポジトリの shia2n-mcp-core には当てていない（上限は src/tools-taskmaster.ts の 1 か所）。計算は src/taskmaster-subs.ts（applySubOps・appendSubs・titleTooLong・appendNotes）、試験は test/taskmaster-subops.test.ts と test/taskmaster-update-ops.test.ts（偽の Firestore で本物の処理に通す）。設定の追加 0 個。
 * v1.151.2（2026-11-29 Naoki「パネルから作業を開くと同じチャットが2個開く」）：保存したタブと今のチャットに、同じ会話が別の住所の形（ChatGPT の /g/…/c/ID と /c/ID、Claude の ?artifact= の有無）で入っていて、2 本開いていた。開く前に会話ごとに 1 つにまとめる（画面の uniqUrls。ふつうのページは # の前までで比べる）。
 * v1.151.1（2026-11-28 開発部・Naoki「保存済みのタブやグループにマークを。Chrome 側でわかりづらい」→ ◆ に OK 10:12）：拡張 1.22.0 が保存済み（進行中）の作業と同じ名前の Chrome のまとまりの頭に「◆ 」を付け、保存していないまとまりからは外す（/manager/ext/yours に 保存済み の名前）。「◆ 」は作業の名前に入れない（groupName・画面の比べ方で外す）。パネルの作業の行にも小さく ◆。
 * v1.151.0（2026-11-27 開発部・Naoki「作業とタブを管理して効率的に仕事を進めるためのものだけど満たしてるか」→ レビュー → 作る前の1枚とデモに OK 09:38）：
 *   ・3 日触っていない「進行中」のチャットを 30 分ごとに寝かせ中へ（15,45 の見回り）。読んだ・書いた・AI が答え始めたら進行中へ戻る（判断待ちは下げない）
 *   ・要対応＝判断待ち＋24 時間以内の見ていない返事（needsYou）。作業の 進み に 要対応・返事待ち。アイコンの数・作業の並び・パネルの数をこの決めにそろえた
 *   ・本体の最初の画面を作業に（要対応 → AI 作業中 → ほか）。チャット・今日・アーカイブは上のタブ。入れている絞り込みは札で出して ✕ で外す
 *   ・完了の候補（3 日触っていない作業）とフォルダなしを 1 行ずつ（本体の一覧の下・パネルの上）。完了・中止・まだ をその場で。似た作業は同じフォルダの中だけ
 *   ・作業の詳細の一番上に「やる」。評価・任せる段階・依頼は「ほかの設定」にたたむ。完了した作業はその場で評価を入れられる（飛ばせる）。見たあとの番は「返事待ち」と表示
 * v1.150.8（2026-11-27 開発部・Naoki「シアニンパネルに通知が多い。拡張機能アイコンのところで」）：/manager/ext/yours の 件数（アイコンの数）を「判断待ち」と「返事が来た（見ていない）24 時間以内」だけにした（46 → 6）。見たあとの Naoki の番は数えない。タブ名の「● 」の住所はそのまま。番の数 に今までの数。拡張は入れ替え不要。
 * v1.150.7（2026-11-26 Naoki「今使ってるものが目立てばいい。俺の番がまとめられてよくわからん」OK 20:55）：上の「あなたの番」の欄をやめ、開いている作業の行そのものを状態で目立たせる（あなたの番＝赤い地と線・白い字の札・○分前から、AI 作業中＝青い札と点滅）。並びは あなたの番 → AI 作業中 → そのほか。広げたタブの一覧で番が来たチャットに ●。開いている・要対応のどこにも出ないチャットは「ほかのチャット」に。
 * v1.150.6（2026-11-26 開発部・Naoki「Naoki の番が目立たない・見逃す」OK 20:48）：パネルの「開いている」のいちばん上に「あなたの番」（返事が来た・Naoki の番を待っている時間の長い順・押すとそのタブが前に出る）、入口「開いている」に赤い数。chatOut に 番の時刻。拡張 1.21.0 向けに /manager/ext/yours（Naoki の番のチャットの住所）＝アイコンの数とタブ名の「● 」。
 * v1.150.4（2026-11-25 開発部・統括「ピンが回答ではなくチャットまでしか戻れない」→ Naoki OK 17:55）：拡張 1.20.0 の答え始めの合図（/manager/ext/turn の AI）に回答の数と ChatGPT の回答の印を載せ、mk_busy に覚える。ピンを作るとき、同じ AI で 3 分以内に答えていたタブが 1 つだけならその会話の住所と回答の番号・印をピンに付け、チャットの住所が空ならチャットにも付ける（2 つ以上なら決め打ちしない）。/manager/ext/pin は回答番号と印も返し、拡張はまずそれで、だめなら同じ文で探す。住所の分からないピンはピンの画面から会話の住所を貼って付けられる（/manager/api/pin-url）。
 * v1.150.3（2026-11-24 Naoki「チャットに飛びたいのにマネージャーくんが開く」）：GPT が道具で作ったチャットは住所を持たず、飛び先が無かった。ピンに住所（mk_pins.url）を持たせ、作るときはチャットの住所を写し、住所の無いピンは拡張が読んだチャットの中身（頭と真ん中の 80 字）から見つけて付ける（linkPinsByText）。分からないときはマネージャーくんで「まだ分かりません」と出す。
 * v1.150.2（2026-11-24 開発部・Naoki「ピンのリンクを取得したらマネージャーくんに飛ぶ」OK 17:34）：ピンのリンク（#pチャット-ピン）を外から開くと、ログインを確かめてから元のチャットの住所に #mkpin-チャット-ピン を付けて移る（?stay で止める）。拡張 1.19.0 がピンの中身（/manager/ext/pin）と同じ文を探して、その出力まで動かし数秒光らせる。ピンの画面に「チャットのこの位置を開く ↗」。
 * v1.150.1（2026-11-24 開発部・Naoki「開いた全てのタブを保存してない？保存は保存したいやつだけ」OK 09:59）：拡張の自動保存（/manager/ext/tabs）とチャットの読み取り（attachGroup）は、保存済みの作業のタブを追いかけるだけにし、作業を作らない。作業ができるのは、パネルの「未保存」の「保存」（work-new＋work-tabs）・「すべて閉じる」の受け箱（add）・統括の整理案だけ。「すべて閉じる」は未保存のまとまりを保存せずに閉じる。
 * v1.148.3（2026-11-23 Naoki「削除したのに復活して入ってくる」）：完了・中止・削除した作業の名前は 30 分、拡張の自動保存（/manager/ext/tabs）とチャットの読み取り（attachGroup）から作り直さない（mk_gone・recentlyGone）。パネルの完了・中止は先に保存して閉じてから状態を変える（逆の順で同じ名前の作業が新しくできていた）。削除は Chrome に残っている同じ名前のまとまりを保存せずに閉じる。
 * v1.148.2（2026-11-23 開発部・Naoki「パネルから消せるようにして」12:01）：保存済みの作業の ⋯ に「削除」（2 回押す）。まず中止で隠し、6 秒たって元に戻さなければ /manager/api/work-delete で消す（元に戻すは中止を外すだけ）。評価や依頼の記録がある作業は /manager/api/work-can-delete で先に断る。
 * v1.148.1（2026-11-23 開発部・Naoki「棚に保存したくないやつはどうしたら」→「足す」11:51）：作業の ⋯ に「保存せずに閉じる」（開いているタブを閉じ、拡張の自動保存のあとで保存したタブを空にする・作業は保存済みに残る・6 秒は元に戻せる）。「すべて閉じる」の確かめに「未分類のタブは保存しない」（先に未分類のタブを閉じてから拡張のしまうを呼ぶ）。拡張機能はそのまま。
 * v1.148.0（2026-11-23 開発部・統括の依頼）：毎朝の控え（cron-backup）の 1 回の発火の上限 MAX_OPS_PER_SLOT を 40 → 250。40 は無料の枠（外への呼び出し 50 回）の時代の値で、今は有料の枠（10,000 回）。JST 04:00〜06:45 の 12 回で約 480 回ぶんしか進めず、1 日ぶん（約 500 回）が入り切らなくなって 11/20〜11/23 の 4 回が時間切れになっていた。src/cron-backup.ts・src/version.ts。設定の追加 0 個。
 * v1.147.1（2026-11-23 Naoki「ここ2段なのもったいない」）：パネルの中ではページの上の帯（ロゴ・名前・アカウント）を出さない。アプリ名と「読み込み直す」はパネル側の帯にある（app-design-rules 6 の①）。
 * v1.147.0（2026-11-23 開発部・Naoki「使わないタブや作業を削除やアーカイブ」→ デモ「タブと作業」に OK 10:34）：作業の状態に「中止」（mk_works の check に追加・closed_at）。中止は TaskMaster のタスクを完了にせず archived。完了・中止はパネルに出さず、本体の「アーカイブ」（#archive・/manager/api/archive）で作業・タブ・ピンから検索し、復元・削除（/manager/api/work-delete・評価や依頼の記録がある作業は消さない）。検索に保存したタブの題と住所（tabs）。パネルの入口を「開いている／保存済み／検索」に、行は名前で開閉・ボタン 1 つ（閉じる／開く）・⋯ に詳細・完了・中止。受け箱は「未分類のタブ」として保存済みに出し、作業に追加できる（src/manager-archive.ts）。
 * v1.146.0（2026-11-22 開発部・Naoki「Chrome のタブは全部閉じてマネージャー側で扱う・パネルがごちゃつく」OK 19:28）：パネルのタブの画面に「全部しまう」（拡張 1.18.0 の tabs-shimau：名前のあるまとまりは作業へ、ほかは「受け箱」へ写してから閉じる・どのウィンドウにも空のタブを 1 つ残す）。/manager/ext/tabs に add（今ある保存に足す・100 本まで）。タブの画面を「開いている作業 → 作業に入っていないタブ（数だけ）→ 棚（フォルダごと・完了は出さない）」に並べ替え、1 行のボタンを「しまう／開く」の 1 つに（ほかは ▸ の中）。
 * v1.145.0（2026-11-22 開発部・Naoki「全てのタブを認識させた上で、統括に整理させる」OK 16:15）：タブの棚卸し（src/manager-census.ts・Supabase mk_census は最新 1 行）。パネルのタブの画面の「棚卸しを統括へ送る」で全ウィンドウのタブを残し、統括が manager__tabs で読んで振り分け案（作業・新しい作業とフォルダ・閉じるタブ）を出す。Naoki がパネルで「この案で並べる」を押すと拡張がタブを作業の名前のまとまりへ移して閉じ、新しい作業を作ってフォルダを決める。拡張機能はそのまま（今ある tab-move・tab-close を使う）。
 * v1.144.0（2026-11-22 開発部・統括から・Naoki OK 15:45）：manager__work に folder（TaskMaster のプロジェクトの名前）。名前が 1 つに当たれば画面のフォルダ選びと同じく setFolder（タスクが無ければ立てる）。0 件か 2 件以上なら何も変えずに候補を返す。返り値に フォルダ と タスク の住所。統括が manager__update の area（部屋の札）で代わりにしていたのをやめるため。
 * v1.143.0（2026-11-22 開発部・統括「manager__list に評価待ちが出ていない」15:17）：manager__waiting の返り値に 評価待ちの件数 と 評価待ち（作業ごと・型・フォルダ・待っている依頼・住所・古い順）を足す。評価待ちは、9便目より後に済んだ依頼でその依頼への評価が無いものと、完了した型つきの作業で評価が 1 つも無いもの（型の無い完了は試しやまとめた重なりなので外す・src/manager-score.ts の pendingScores）。道具の欄は変えず返り値だけ足すので、つないだままのチャットにも出る。
 * v1.142.0（2026-11-22 開発部・マネージャーくん 9便目の 2・Naoki「気付いたことも改善しつつ進めて」14:55）：改善係（src/manager-kaizen.ts）。月曜 9 時台に週 1 回、前の回からの評価の一言・止まった依頼・型ごとの数を材料に、作業「マネージャーくんの改善係」へ見直しの依頼を出す（出どころ 改善係・すぐ動く・案を出すだけで保存しない）。実行係は案を manager__propose で 1 件ずつ出し、段階 1 なので OK待ち になる。材料が無い週は出さない。設定の画面に「今すぐ動かす」。気づきの直し：作業をまとめるとき依頼・評価・保存したタブ・型・フォルダ・タスクも移す（前は依頼と評価が消えていた）、移さなかったタスクは完了に。似た名前の作業を「今」と作業の画面で案内し、1 押しで TaskMaster につながっている方へまとめる。Supabase は manager_kun_kaizen_source。
 * v1.141.0（2026-11-22 開発部・マネージャーくん 12便目・Naoki「タブはもっと管理しやすく。フォルダから辿る・保存が不要なタブは削除かアーカイブ・先にタブを作ってページを追加」→ OK 14:44）：パネルの「タブ」をフォルダ ▸ 作業 ▸ タブの木に（左・真ん中・右の見出しはやめ、作業の行に画面の名前）。＋新しい作業（名前とフォルダ → 作業と TaskMaster のタスク、拡張が新しいタブ 1 本でまとまりを作る）、今のタブを入れる、タブを 1 本ずつ外す（開いていれば閉じる・閉じていれば保存から外す）、完了した作業はアーカイブにたたむ、保存したタブの削除（元に戻せる）。読み口 POST work-new・work-tabs、作業の返す形に 保存したタブ（住所と題）。シアニンパネル 1.17.0 と組。設定の追加 0 個。
 * v1.140.0（2026-11-22 開発部・マネージャーくん 11便目・整理の確定案の③④）：パネルの入口を 今・タブ・探す の 3 つに（「作業」「今日」はパネルでは出さず、今日やったことは「今」の下に 8 件まで）。作業の画面を使う順に：フォルダとタスク → チャット → 評価 → 段階と依頼、保存したタブ・PR・やったこと・ピンは件数だけ見せてたたむ。段階 0 で依頼の無い作業は依頼の欄を出さない。棚の下の「実行係の設定」「NotebookLM へ書き出す」は「設定」の中へ。設定の追加 0 個。
 * v1.139.0（2026-11-22 開発部・Naoki「ピンをつける時に『26日7時』とかって指定してつけれる？そのピンのリンクみたいなの作れたりする？」）：manager__pin の説明に「Naoki が題を言ったらその言葉をそのまま題にする」「リンクを押せる形で返す」を足し、ピンの返す形に リンク（https://manager.shia2n.jp/#p<チャット>-<番号>）を足した。ピンの画面に「リンクをコピー」。設定の追加 0 個。
 * v1.138.0（2026-11-22 開発部・マネージャーくん 10便目・Naoki「フォルダ＝TaskMaster のプロジェクト、部屋は札」に OK 14:08）：作業にフォルダ（TaskMaster のプロジェクト）とタスク（1 対 1）。フォルダを選ぶと同じ名前のタスクが立つ・すでにあるタスクにもつなげる（繰り返しのタスクと、ほかの作業につながったタスクは除く）。完了は両方へ（作業の完了 → タスクも完了、TaskMaster で完了 → 15・45 分ごとに作業も完了）、期日と重要度も 15・45 分ごとに写す。画面：棚・「今」・作業の一覧をフォルダで束ねる（Claude・ChatGPT のプロジェクト名は「部屋」として絞り込みに残す）、作業の画面に「フォルダとタスク」、フォルダの無い作業は「今」で選べる、パネルの「チャット」を「探す」にして作業の名前も当たる、作業の終わりの言葉を「完了」に。読み書きは src/manager-folders.ts。Supabase は manager_kun_folders_tasks。
 * v1.137.0（2026-11-22 開発部・Naoki「作業とか今で『完了にする』できる？」「保存してあるタブはサイドパネルから呼び出せない？」）：「今」のカードと作業の一覧に「完了」（パネルではタブを保存して閉じる・6 秒は「元に戻す」）、作業の画面の「済みにする」を「完了にする」に。パネルの「タブ」の一番上に「保存したタブ（閉じている作業）」を並べ、「開く」でまとまりごと戻す（完了した作業も）。シアニンパネル 1.16.1 と組。設定の追加 0 個。
 * v1.136.0（2026-11-22 開発部・マネージャーくん 9便目の 1・Naoki「僕が作業評価すればいいかな。クオリティと仕組みの観点で。両方100点になったら自動化」→ OK 13:45）：作業の型（mk_works.kind・型ごとの段階 mk_kinds）と評価（mk_scores：クオリティ・仕組み 0〜100 と一言・作業か依頼に付ける・依頼の評価は付け直せる）。両方 100 点で、型があれば型ごと（開いている同じ型の作業も）段階 2、型が無ければその作業だけ段階 2。型の段階が 2 なら、あとから型を付けた作業も最初から 2。作業の画面に評価の欄・型の直近 5 回の平均と前の 5 回からの上がり下がり・「OK で実行に戻す」、依頼のカードに「評価する」、作業の進みに 評価待ち。manager__work に kind、ai_log__add の 次に で型も渡すよう案内。計算は src/manager-core.ts の kindName・checkScore・isPerfect・scoreTrend・needsScore、型と評価の読み書きは src/manager-score.ts、試験は test/manager-core.test.ts。Supabase は manager_kun_scores。改善係（評価の一言からレシピ・スキルの直しを提案）は 9便目の 2。
 * v1.135.0（2026-11-22 開発部・Naoki「一つのサイドパネルで3つ分管理は無理？」→ OK 13:35）：パネルの「タブ」を全部のウィンドウに広げた。ウィンドウごとの見出し（画面の左からの位置で 左の画面・真ん中の画面・右の画面、このパネルの画面に印）の下に、まとまりとバラのタブ。ほかの画面のまとまりは「この画面へ移す」。シアニンパネル 1.16.0 と組（前の 1.15.x の形の知らせも読める）。設定の追加 0 個。
 * v1.134.1（2026-11-22 開発部・Naoki「サイドパネルのデザインを整理して。やるのボタンとか浮いてる」）：パネルの見た目を作り方の 1 枚 6 節へそろえた。上の切り替えは黒い板をやめて下線、誰の番の札は色の点＋字、「今」のカードは左の色の帯をやめて行の真ん中に色の点、「やる」は #b45309 の小さなボタン、暗い画面の字の濃さを直した。タブの見出しは「このウィンドウの」と書く。シアニンパネル 1.15.1（ウィンドウが何枚あっても二重に開かない）と組。設定の追加 0 個。
 * v1.134.0（2026-11-22 開発部・マネージャーくん 8便目・Naoki「OK」13:08）：パネルの「今」。動いている作業を Naoki の番 → AI が作業中 → 待ちなしの順にカードで並べ、「やる」でその作業のタブを前に出し、返事が来たチャットを選び、ほかのまとまりはたたむ（拡張が動かす）。カードのチャットを押すとそのタブへ飛ぶ。works に 今のチャット（返事が来た → Naoki の番 → AI の順に 3 本）・最後にやったこと・タブ を足した。拡張が台帳の変化を知らせたら画面を読み直す。シアニンパネル 1.15.0（通知・アイコンの数・入れ替え時の読み取りの入れ直し）と組。計算は src/manager-core.ts の nowChats、試験は test/manager-core.test.ts。設定の追加 0 個。
 * v1.133.0（2026-11-22 開発部・マネージャーくん 7便目・Naoki「OK」12:17）：タブの保存・タブ管理・状態。mk_chats に turn（AI＝書いている途中／新着＝見ていないうちに返事が来た／Naoki＝見た）、mk_works に tabs（まとまりの中身・チャット以外も）。拡張の口 /manager/ext/turn と /manager/ext/tabs（拡張の鍵・書くだけ）。返事が来たかは全文が変わったときだけ（裏で開いたタブでは点かない）。作業の進み（Naoki の番・AI が作業中・依頼の済み／全部・まとまりの色 赤青緑灰）を works と work に足し、タブのまとまりの名前は分野を問わず同じ名前の作業へ入れる（未分類に新しい作業ができにくい）。画面：作業とチャットに誰の番、作業に保存したタブと最後にやったこと、パネルに「タブ」（まとまり・バラのタブ）。シアニンパネル 1.14.0 と組。計算は src/manager-core.ts の turnLabel・nextTurn・workProgress・checkTabs、試験は test/manager-core.test.ts。Supabase は manager_kun_tabs_turns。
 * v1.132.1（2026-11-22 開発部・Naoki「タブを作るだけだと反映されない」）：タブのまとまりの名前を受けたとき、台帳にまだ無いチャットは行を作って作業に入れる（前は飛ばしていた）。ChatGPT のチャットの住所を /c/<番号> の形にそろえる（プロジェクトの部分が途中で変わり、同じチャットが別の住所に見えていた）。今ある行の住所もそろえた。
 * v1.132.0（2026-11-22 開発部・マネージャーくん・Naoki OK 09:55）：Chrome のタブのまとまりの名前 → そのチャットの作業（拡張がチャットを読むときに名前を一緒に送る・あとからまとめた・名前を変えたときは POST /manager/ext/group で送り直す。同じ分野の開いている作業から同じ名前を探し、無ければ作る）。作業の画面（パネル）に「今のタブをこの作業に入れる」（POST work-attach-url・台帳に無ければ行を作る）。画面は、開いている作業に順番待ち・実行中の依頼があれば 15 秒ごと、一覧と OK待ちは 60 秒ごとに読み直す（Naoki「ページ遷移しないと完了に変わらなかった」）。拡張は shia2n-core 1.13.0。
 * v1.131.0（2026-11-22 開発部・マネージャーくん 6便目・Naoki OK 09:31）：任せる段階と自動実行（src/manager-run.ts 新設）。作業に段階（0＝実行しない・1＝OK で実行・2＝そのまま実行）、作業の下に依頼（表 mk_requests：OK待ち→順番待ち→実行中→済み／止まった／やめた）。実行役は Claude Code のルーティン 1 本（API で呼ぶ・住所と鍵は mk_settings・画面には鍵の末尾だけ）。呼ぶ前に状態を書き換えて 1 回だけ呼び、返事が来なければ止まったにする（二重に動かさない）。同じ作業で同時に動くのは 1 つ。新しい道具 manager__propose（チャットが依頼を出す）・manager__report（実行係が結果を返す・次の順番待ちが動く）。OK待ちは TaskMaster に「OK待ち：…」。直しは同じ作業に「直し」の依頼を出し、実行係がスキルの直しの入口（skills__feedback_add）に言葉を貯めてから直す。30 分ごとの見回りで順番待ちを動かす。新しい鍵は 0 個（ルーティンの鍵は Naoki が画面で入れる）。
 * v1.130.1（2026-11-22 開発部・マネージャーくん 細い画面の直し・Naoki「ぎゅうぎゅう・作業に行き着くまでが遠い」08:52）：細い画面（シアニンパネル）の上に「作業・チャット・今日」の切り替えを置き、最初は開いている作業を分野ごとに並べる（1 回押せば作業）。状態の札は横に流し、AI・取り組み・分野・NotebookLM は「絞り込み」にたたむ。余白を詰めた。広い画面の NotebookLM は棚の下へ。src/manager-page.ts のみ。
 * v1.129.0（2026-11-22 開発部・マネージャーくん 5便目・Naoki OK 08:10）：作業（分野 ＞ 作業 ＞ チャット）。表 mk_works（名前・分野・状態 進行中／済み）と mk_chats.work_id、mk_done.link。新しい道具 manager__work（チャットを作業に入れる＝同じ分野の開いている作業から同じ名前を探し無ければ作る・済みにする・PR を残す）。ai_log__add は同じ分野の開いている作業を返し、最初の返事の前に作業を決めるよう 次に で伝える。manager__update に work・work_state、manager__done に link。画面は左の棚を 分野 ＞ 作業 の木にし、作業の画面（チャット・PR・やったこと・ピン・済み・名前・まとめる）。シアニンパネルの中では、作業のチャットをタブのまとまりで開く・たたむ・閉じる。前からある道具に足した欄がつないだままのチャットに見えないことがあったので、作業は新しい道具 1 本でも扱える。新しい鍵は 0 個。
 * v1.128.1（2026-11-22 開発部・マネージャーくん 4便目の直し）：manager__get_pin の q が見えていないチャット（古い形の道具を持つもの）が chat に題の言葉を入れたとき、その名前のチャットが無ければピンの題から探す。src/tools-manager.ts のみ。
 * v1.128.0（2026-11-22 開発部・マネージャーくん 4便目・Naoki OK 07:15）：分野の棚・やったこと・題名でピン。mk_chats に area（分野）と area_src（拡張・チャット・手）、表 mk_done（やったことの 1 行）と関数 mk_last_asks。シアニンパネルが Claude・ChatGPT のプロジェクト名を送り、それを棚にする（画面と道具で決めた分野は上書きしない・ai_log__add はまず役割を入れる）。道具 manager__done（区切りごとに「○○をした」）、manager__get_pin に q（ピンの題の言葉で呼ぶ・候補つき）、manager__update と manager__list に area。画面は左に分野の棚、チャットにやったことの時系列、「今日・今週やったこと」（拡張だけのチャットは最後の頼みごとで代わりに）、ピンは題で見せる（番号は出さない）。新しい鍵は 0 個。
 * v1.127.0（2026-11-22 開発部・マネージャーくん 3便目・Naoki OK 00:05）：台帳をほかのアプリとつなぐ（src/manager-links.ts）。判断待ちになったら TaskMaster に「判断：チャットの名前」（マネージャーくんへのリンクつき）、外れたら済み（mk_chats.tm_task_id・道具・画面・30 分ごとの見回りで合わせる）。Notion の Sessions は「チャットURL」が同じ行を読むだけで、画面と manager__get_pin にリンクを出す。haAku の取り組みを読んでチャットに結べる（initiative_no・画面で絞れる）。NotebookLM 向けに、Naoki が共有した Google ドキュメント 1 枚へピンの全文と台帳の 1 行を 30 分ごとに書き直す（中身が変わったときだけ・FIREBASE_SA_EMAIL の身分）。設定は mk_settings。新しい鍵は 0 個。
 * v1.126.2（2026-11-21 開発部・マネージャーくん 2便目の直し 2）：ChatGPT の画面の作りが変わり（往復ごとの箱 data-turn-key・発言 data-user-message-bubble・返事 data-response-body）、シアニンパネルが ChatGPT を 1 本も読めていなかった（Claude 側は読めていた）。パネル側の読み方を直すのと合わせ、往復の番号を受けて前の分と足し合わせる（mk_chats.turns_json・ChatGPT は画面に出ている往復しか描かないため、読めなかった往復を消さない）。
 * v1.126.1（2026-11-21 開発部・マネージャーくん 2便目の直し）：本番の確かめで、claude.ai のチャットの AI が Claude Code の住所を ai_log__add に渡し、印「（台帳 #N）」を書かずに 1 本が台帳に 2 行になった。直し 2 つ：ai_log__add は住所があっても（予約タスク以外は）印を書かせる／印の行の住所が拡張で読めないページ（Claude Code のセッションなど）なら、読めたチャットの住所で結び直す。
 * v1.126.0（2026-11-21 開発部・マネージャーくん 2便目・Naoki OK 22:36）：シアニンパネルが Claude と ChatGPT のチャットの全文を自動で読んで送る口 POST /manager/ext/capture（拡張用の書くだけの鍵・sha256 だけを mk_ext_keys に持つ）。台帳との結び方は ①住所 ②全文の中の「台帳 #N」 ③新しい行。全文は mk_chats.transcript に上書き、検索でも探せる（mk_search を直した）。ai_log__add は住所の無いチャットに「最初の返事の末尾に（台帳 #N）と書く」を返す。画面に全文の表示と、パネルの中での「この拡張をつなぐ」。独自の住所 manager.shia2n.jp（wrangler の routes・workers.dev は明示して残す）。Firebase の承認済みドメインに manager.shia2n.jp を足すのは Naoki の手。
 * v1.125.0（2026-11-21 開発部・マネージャーくん 1便目・統括の依頼）：Claude と GPT のチャットの台帳とピン。ai_log__add が会話の最初に台帳（Supabase の mk_chats）へこのチャットの行を作り、チャット番号を返す（立てる道具を別に作らず一本化・chat_url を受ける・予約タスクの行は最初から閉じた）。道具 manager__pin（「これピン」で回答の全文を題つきで残す・チャットの中で #1 から）・manager__update（状態 進行中・判断待ち・寝かせ中・閉じた と何をしているかの 1 行）・manager__search（題・1 行・ピンの全文）・manager__get_pin（別のチャットから「○○のピン 3」で全文）・manager__waiting（判断待ちの一覧・統括が起動したときに読む）・manager__list。Claude の入口と GPT の入口（/content/mcp・/anken/mcp）の両方に出す。画面は /manager（一覧・状態で絞る・検索・ピンの目次・全文・編集。Firebase のログインで Naoki 本人だけ。右上は共通の外枠を束ねて同梱）。表は sql/manager.sql（Supabase に入れ済み）、中身は src/manager-core.ts（計算だけ・試験は test/manager-core.test.ts）・manager-store.ts・tools-manager.ts・manager-http.ts・manager-page.ts・manager-assets.ts。設定の追加 0 個。
 * v1.124.0（2026-11-21 開発部・Naoki 12:44）：content_os__put_images が、受け取ったものを先頭のバイトと Content-Type で確かめ、画像（png・jpeg・webp・gif）でなければ置かずに failed に数える（ドライブの非公開ファイルを download_url で渡すと、ログイン画面の HTML が .png の名前で保存されていた）。種類も中身で決める。download_url がドライブの住所なら番号を取り出してドライブから直接読む。1 枚でも置けなければ ok:false・partial:true・failed を返す。中身は src/image-sniff.ts、試験は test/image-sniff.test.ts。設定の追加 0 個。
 * v1.123.0（2026-11-21 開発部・募集記事の実績スクショを位置どおりに）：content_os__put_images の files の 1 枚ごとに drive_file_id（Google ドライブのファイルの番号）と at（本文の印の文字）を足した。drive_file_id は zoom-to-youtube 第56版の ArchiveApi.readDriveImage（Naoki のふだんの許可・drive.readonly）で読み、だめなら機械用の身分で読む。at は content-os の put-post-images が、その文字を含む段落 1 つのすぐ後ろへ画像を入れる（先に全部の印を下見し、1 つでも当たらなければ 1 枚も置かない）。drop_markers=true で入れ終わったあと印の段落を外す。download_url は省けるようにした（drive_file_id と どちらか 1 つ）。content-os と zoom-to-youtube を先に本番へ出すこと。設定の追加 0 個。
 * v1.122.0（2026-11-17 開発部・X攻略くんの 8 本を外向けの窓口に・統括の依頼）：OfficialGate に tools（説明文と引数の形）と run（権利を取り直し、member.auth_uid＝本人の番号で道具を動かす）を足した。registerXbunsekiTools に本人の番号の取り方（uidOf）を渡せるようにし、省略時は今までどおり Naoki の行。外へ出せる道具の名簿は src/official-gate.ts の OFFICIAL_GATE_TOOLS（xbunseki の 8 本だけ）。Naoki 用の /mcp の道具の動きは変えていない。試験は test/official-gate.test.ts。設定の追加 0 個。
 * v1.121.0（2026-11-17 開発部・外向けの窓口・統括の依頼・Naoki OK 15:25）：OfficialGate を足した（src/official-gate.ts）。外向けの MCP の窓口 shia2n-mcp-official（official/ のフォルダ・別の Worker・別の札の置き場）がサービスの結びで呼ぶ。login＝つなぐ画面の Google ログインの札を門番（/gate/resolve と同じ中身・auth_attempt に X-App mcp-official で残る）で確かめて member の番号と権利を返す／rights＝いまの権利（期限切れは外す）と member_access の開くものを返す。名前・メールは返さない。外向けの窓口に Supabase の鍵は渡さない。このファイルの道具・入口・札には触っていない。設定の追加 0 個。
 * v1.120.0（2026-11-17 開発部・タスク「作った画像の保管」・Naoki OK 11:01）：content_os__put_images が投稿（post_id）にも画像を置けるようにし、20 枚まで受ける（4 枚ずつ読んで送る）。投稿へは content-os の /api/internal/put-post-images が本文の末尾に画像として足し、ドライブの「コンテンツくん/月/日付_題/画像ポスト/」へも写す（zoom-to-youtube 第45版で 20 枚まで）。content_os__update_post に x_url を足した。GPT の入口 /content/mcp に content_os__add_post・content_os__update_post を出した（GPT で作って X で直接予約した画像ポストを残すため）。content-os と zoom-to-youtube を先に本番へ出すこと。設定の追加 0 個。
 * v1.119.0（2026-11-16 開発部・Naoki OK 16:04「マーケくん全体的に重い」）：正本 shia2n-skills のファイルを、木の印 sha で読み（/git/blobs）、同じ印は同じ Worker の手元で使い回す（blobText・上限 3000）。readAll は木の印ごとに読んだ結果を使い回し、木（tree）も返す。棚の一覧 shelf は木を 2 本読むだけにし、アイコン・レシピ・仮説も印で読む。測った値：棚の一覧 4.6 秒と 7.8 秒（16:05・Naoki の Chrome）。印が同じなら中身も同じなので古い中身は出ない。設定の追加 0 個。
 * v1.118.0（2026-11-16 開発部・Naoki OK 15:40）：棚の画面（マーケくん 素材 › スキル）から生徒に出す・引っ込めるための SkillsReader.publish・unpublish。中身は skills__publish・skills__unpublish と同じ関数 publishSkills・unpublishSkills に切り出した（点検が 2 か所に分かれないため）。返りに main のコミット at（棚の読み直し用）。設定の追加 0 個。
 * v1.117.0（2026-11-16 開発部・Naoki OK 15:00）：スキルを生徒に出す道具 skills__publish と引っ込める skills__unpublish。Naoki の一言で、main のそのスキルのフォルダを public の枝へ 1 コミットで写す（中身はファイルの印 sha をそのまま使う）。SKILL.md は 見せる相手（社内の印＋Naoki が言ったキー）と 生徒の版 だけ書き換え、main の頭の欄も付け替える（版は上げない）。出す前の 3 つを道具の側で通す：①入れてはいけないファイル（hypotheses.md・code-facts.md・code-changes.md・feedback/）は止める、内部の言葉（クライアント名・本名・メール・本人用の道具やアプリの名前）は行を返して accept_hits まで出さない ②呼ぶスキル（refs）が生徒の版か同じ回に無ければ止める ③出す相手のキーが無い・本人／事業部なら止める。引っ込めるときは、ほかの生徒の版が呼んでいれば止める。計算は src/publish-core.ts、試験は test/publish.test.ts。設定の追加 0 個。
 * v1.116.0（2026-11-16 開発部・Naoki OK 14:30「直しを貯めるのと、任意の僕のタイミングで改善の両方ができるように」）：直しの記録。skills__feedback_add（作業中の Naoki の直しを言葉のまま、正本 shia2n-skills の feedback/<スキル>.md へ 1 行ためる）・skills__feedback_list（スキルごとの未反映の数と改善の目安＝未反映 2 件。1 本なら全件）・skills__feedback_resolve（反映済み／見送り）。skills__save に feedback_ids（保存と同時にその直しを反映済み 新しい版にする）と、本文を変えたら「使っているレシピ」（固定している版と上げる必要）を返すようにした。置き場を skills/ の外にしたのは、生徒の版や GPT の zip にスキルのフォルダごと写しても直しが外へ出ないため。計算は src/feedback-core.ts、試験は test/feedback.test.ts。Claude と GPT の両方の入口に出る。設定の追加 0 個。
 * v1.115.1（2026-11-16 開発部）：レシピの流れの節は「## 流れ」ちょうどの見出しだけを読む。「## 流れの決まり」を流れと取り違え、書き直しで流れを別の節へ書いたため。設定の追加 0 個。
 * v1.115.0（2026-11-16 開発部・Naoki「直して」12:29）：GPT の入口 /content/mcp に UTAGE の写しを読む 4 本（status・read・search・get）を足した。過去のファネル・シナリオを LP や配信の見本にするため。取り直しの run は出さない。写しの文面は差し込みの印（%name% など）と Naoki 自身の送り元・Zoom だけで、読者の情報は入らない。設定の追加 0 個。
 * v1.114.0（2026-11-16 開発部）：カテゴリに「進め方」。入口は進め方を補強の候補に出さない。
 * v1.113.1（2026-11-16 開発部）：入口が漢字 1 文字＋送りがな（売れ・伸び）を拾う。
 * v1.113.0（2026-11-16 開発部・スキルの大きさ・Naoki OK 11:01）：規格 8 節の大きさ（小＝部品・中＝手順・大＝レシピ）の注意。skills__save は部品（手順を含まないカテゴリ）が 80 行を超えると注意、recipes__save は選んで入れるスキル（基本スキルを除く）が 3 本を超えると注意。止めはしない。計算は src/skill-save-core.ts の skillSize・recipeSizeWarning。設定の追加 0 個。
 * v1.112.0（2026-11-16 開発部・スキルのアイコン・Naoki OK 10:18）：スキルのアイコンの決まり（アプリと同じ葉の形・くぼみ・波・線 1 本の絵で、白黒を反転：薄い地に色の線と縁。色はジャンル 6 つで決まる）。skills__save に icon（24×24 の線の絵）を足し、assets/icon.svg・icon-small.svg と ChatGPT／Codex 用の agents/openai.yaml（表示名・何に使う・アイコン・ブランドの色）を道具が作る。絵が無いと注意。ジャンルを変えたら今の絵を新しい色で作り直す。棚（SkillsReader.shelf）が各スキルの icon を返す。計算は src/skill-icon-core.ts、試験は test/skill-icon.test.ts。設定の追加 0 個。
 * v1.111.0（2026-11-16 開発部・スキルクリエイターの便・Naoki 09:56）：skills__save（スキル 1 本を正本へ保存。保存の前に規格 STANDARD.md を道具の側で必ず確かめる：頭の欄・ジャンル 6 つ・カテゴリ 5 つ・見出しの順・500 行未満・参照は 1 段まで・新しいものは 1.0・本文を変えたら版を上げる。新しく作るとき似たスキルがあれば止まり、理由 new_reason があるときだけ作る。check_only で確かめだけ。規格の前の 15 本は見出しと長さを注意にとどめる）と recipes__save（レシピを AI から作る・直す。棚と同じ writeRecipeText を通す）。計算は src/skill-save-core.ts、試験は test/skill-save.test.ts。正本に skills/shia2n-skill-creator（表示名「スキルクリエイター」）。設定の追加 0 個。
 * v1.110.1（2026-11-16 開発部）：recipes__find の当て方を実物の 16 本と 2 本で直した。ひらがなを区切りに（「を作って」だけで当たっていた）・それだけで作れるスキル（手順・スタイル）のほうが近ければレシピを勧めない・補強はレシピにまだ無いカテゴリだけ（スタイルを 2 つ重ねない）。設定の追加 0 個。
 * v1.110.0（2026-11-16 開発部・スキルの棚の便 4・Naoki OK 08:50）：入口の道具 recipes__find を足した。依頼の文から、合うレシピ（多くて 3 つ）と、いちばん合うレシピに足せる補強のスキル（多くて 3 つ・入っているもの・ぶつかるもの・ガードは出さない）を返し、人への聞き方（「このレシピを使います。補強にこのスキルも使いますか？」）を添える。レシピが無ければスキルだけを返す。計算は src/recipe-find-core.ts（2 文字ずつの重なり・AI は呼ばない）。正本に入口のスキル shia2n-router を置き、Claude と GPT はそのスキルか道具の説明で最初に呼ぶ。設定の追加 0 個。
 * v1.109.0（2026-11-16 開発部・スキルの棚の便 3・Naoki「進めて」08:28）：レシピの「## 流れ」をワークフローとして読む・書く（src/recipe-write-core.ts の parseFlow・renderFlow・replaceFlow）。手順 1 つ＝題・説明・使うスキル（レシピに入っているものだけ）・人の確認・プロンプト（```プロンプト の囲み）。前の番号つきの書き方も読める。saveRecipe が 表示名 title と flow を受ける。recipes__get は 流れ（手順の配列）と title を返し、説明に「流れを上から 1 つずつ進め、プロンプトがあればその文で作り、確認があれば止まる」と書いた。recipes__list・棚も title を返す。設定の追加 0 個。
 * v1.108.0（2026-11-16 開発部・スキルの棚の便 2・Naoki OK 08:16）：シアニン式スキル規格 1.0（正本の STANDARD.md）の欄を読む。parseSkillHead が 表示名 title・ジャンル genre（6 つから 1 つ）・カテゴリ category（手順・スタイル・コメント・レビュー・ガード）・媒体 media・参照 refs・ぶつかる conflicts・基本／選択 kind を返し、skills__list・SkillsReader.shelf・生徒のカードに載せる。設定の追加 0 個。
 * v1.107.2（2026-11-16 開発部）：正本 shia2n-skills を枝の名前（main・public）で読むときは、毎回ちがう住所＋no-cache にして途中の置き場の写しを使わない（src/tools-skills.ts の gh）。保存の 10 分後もマーケくんの棚に前のコミットの中身が出たため（本番で確かめた）。skills__・recipes__ の読みも同じく新しくなる。設定の追加 0 個。
 * v1.107.1（2026-11-16 開発部）：SkillsReader.shelf(at) に保存の直後のコミット（40 桁）を渡すと、その時点を読む。GitHub が main の読み取りを 1 分ほど前の形で返し、保存した直後の棚に前の中身が出たため（本番で確かめた）。saveRecipe・addHypothesis・updateHypothesis は at（40 桁）も返す。設定の追加 0 個。
 * v1.107.0（2026-11-16 開発部・スキルの棚の便 1・Naoki OK 00:36・Tasks https://www.notion.so/4199c6c1c439810a8938cd2995c6e9c4）：SkillsReader に シアニン用の棚の口を足した（shelf＝スキル・生徒の版・レシピ・仮説を 1 回で／saveRecipe＝レシピの組み合わせ・強さ・何に使うかを書き版を 1 つ上げる・新規も／addHypothesis・updateHypothesis）。呼ぶのはマーケくんの管理画面だけ。決め（Decisions 2026-11-16）：選択スキルは版で固定、@最新 は基本スキル（BASE_LATEST＝shia2n-x-review）だけ。書く関数 writeHypotheses の中身を writeSkillsFile（正本のファイル 1 つを 1 コミットで書く・新規も）へ分けた。計算は src/recipe-write-core.ts、試験は test/recipe-write.test.ts。設定の追加 0 個。
 * v1.106.1（2026-11-15 開発部）：/diag?check=skills_write で、書く鍵 GITHUB_TOKEN が shia2n-skills に書けるかを確かめる（一時の枝を作ってすぐ消す）。src/diag.ts。設定の追加 0 個。
 * v1.106.0（2026-11-15 開発部・レビューを動く仕組みに・Naoki OK 23:00）：hypotheses__add・hypotheses__update（シアニンの仮説を正本 shia2n-skills の skills/<スキル>/references/hypotheses.md に言葉のまま足す・状態を変える。main に直接 1 コミット。書く鍵 GITHUB_TOKEN）。書く関数 writeHypotheses は後で作るアプリの画面からも使う。レシピの行「スキル名@最新」を読めるようにし、recipes__get は @最新 のスキルを main の今の版で読み、references/ の .md（コードの数字の表・仮説）も 参考 に入れて返す。計算は src/hypothesis-core.ts と src/skills-core.ts、試験は test/hypotheses.test.ts。設定の追加 0 個。
 * v1.104.0（2026-11-15 開発部・Naoki OK 18:19）：skills__get に name=用語集（または glossary）を足した。正本 shia2n-skills の main の GLOSSARY.md（スキル・レシピ・カテゴリなどの言葉の定義）を返す。skills__list の戻り値にも用語集の読み方を 1 行。設定の追加 0 個。
 * v1.103.0（2026-11-15 開発部・スキルズの管理 3便目「生徒に届ける口」Naoki OK 15:45）：マーケくんから生徒に出しているスキルを読む口 SkillsReader（list＝その人の権利で見せてよい並び／zip＝1 本を claude.ai に上げられる zip にして返す）。読むのは public の枝だけ。サービスの結びでだけ呼べる・外からは呼べない。GitHub の鍵はここにだけ置き、マーケくんには渡さない。中身は src/skills-reader.ts と src/skills-zip.ts（計算だけ）、試験は test/skills-zip.test.ts。設定の追加 0 個。
 * v1.102.0（2026-11-15 開発部・Naoki「自分用と生徒公開用のアプデを分けたい」15:26 → 確定案 OK 15:28）：skills__get に channel（latest＝main の最新版・既定／student＝生徒に出している版だけを置く public の枝）。skills__list に purpose（何に使うか）と public_version（生徒の版）。生徒に出す最初の 1 本は cyaninn-x-article-zero-to-one 1.0。試験は test/skills-core.test.ts。設定の追加 0 個。
 * v1.101.0（2026-11-15 開発部・スキルズの管理 2便目・依頼 https://www.notion.so/4199c6c1c43981788264fa7286081a84）：skills__list（正本 antoshia2n/shia2n-skills のスキルの一覧と、版・使う場所・見せる相手・担当・最終更新。where・owner で絞る）と skills__get（1 本の SKILL.md の全文か、同じフォルダのファイル 1 つ）。どちらも読むだけ。GPT の入口 /content/mcp にも出す。中身は src/tools-skills.ts と src/skills-core.ts（計算だけ）、試験は test/skills-core.test.ts。鍵は db__impact と同じ GITHUB_READ_TOKEN（無ければ GITHUB_TOKEN）。設定の追加 0 個。
 * v1.100.2（2026-11-14 開発部・Naoki「Google スライドにさえできれば Pics で1枚ずつ AI 編集できる」15:30・「各提案で OK」15:32）：スライド制作スキルを v2.6 にした。①配置表の無い枚は急ぐなら画像のまま出す（字は Pics で直す）②書き出し後の直しは Pics で、素材の画像は選ばない。良くなった枚は見本と決まりへ③デッキを閉じるたびに見た目の学びを2〜5行にまとめ、OK ならトーンの棚へ上書きして育てる。コードの動きは変えていない。
 * v1.100.1（2026-11-14 開発部・Naoki「全体のコードレビューとか挙動とか UI のチェック」14:58）：①台本を入れ直すと、残した画像の配置表（put_layout）が消えていたのを直した（書き出しで字を直せる枚が画像に戻るため）②書き出しのひな形を、見出し・小見出しと大きい面・長い罫線だけにした（12:23 の書き出しで、点数の棒や画面のモックの枠が残り使えなかった）③回のリンクの差し替えは「Google スライド」の名前の行だけにした（手で貼ったほかのスライドの住所を消さない）④add_material で外した素材は、台本の入れ直しで自動で入れ直さない（デッキの materials_off）。試験は test/slides.test.ts。設定の追加 0 個。
 * v1.100.0（2026-11-14 開発部・スライド制作 便6・作る前の 1 枚に Naoki OK 14:46）：デッキをコンテンツくんのセミナーの回（posts）に結ぶ。slides__start の post_id（省くと同じマップ mm_url から作った回が 1 件なら自動）・slides__link_post。slides__export_gslides が、結んだ回の memo_links に「Google スライド」の住所を入れる（差し替え）。slides__find_material の from=slides で過去のデッキの描いた枚を言葉で探す。スキル v2.5。回の正本はコンテンツくんのまま（14:45 Naoki）。試験は test/slides.test.ts。設定の追加 0 個。
 * v1.99.1（2026-11-14 開発部・スライド制作 便5b）：トーンの棚（KV の slide_tones_v1）。slides__save_tone（今のデッキの決まりと見本の画像に名前を付けて残す）・slides__list_tones・slides__switch_tone（デッキのトーンを替え、描いた枚を描き直しにする）・slides__start の tone_id。slides__set_tone の inspire に参考デザインの画像（スワイプくんの id か仕組みの置き場の住所）を入れ、slides__get が inspire_images を返す。スキル v2.4（2b トーンを替える・2c 参考デザインは決まりだけ取り出して見本 2 枚）。試験は test/slides.test.ts。設定の追加 0 個。
 * v1.99.0（2026-11-14 開発部・スライド制作 便5a・作る前の 1 枚に Naoki OK 13:44）：slides__find_material（スワイプくんの画像のある件を探す）・slides__add_material（1 枚の素材に足す・外す。受ける住所は仕組みの置き場だけ）。枝の「スライドの指示」の参考にスワイプくんの id 入りの住所があれば、put_plan で画像を素材へ自動で入れる。スキル v2.3。マーケくんの実績の棚・メディアの棚は、載せてよい行が 0 件のため今回は外した（止める条件どおり）。試験は test/slides.test.ts。設定の追加 0 個。
 * v1.98.1（2026-11-14 開発部）：書き出しのひな形を、面・線と、見出し・小見出し（見出しの 0.6 倍以上の字）の入力欄だけにした。1 回目の書き出しで「テキストを入れる」が 1 枚に 30〜40 個並び、使えなかったため。applyPlan が描いている途中のデッキを「台本 OK」に戻していたのも直した。
 * v1.98.0（2026-11-14 開発部・スライド制作 便4・作る前の 1 枚に Naoki OK 11:49）：slides__put_layout（1 枚を配置表で書き戻す：字＝text・面＝rect・線＝line・字の無い絵と素材＝image。絵は files で渡し R2 の /slides/img/ に置く）と slides__export_gslides（配置表から Google スライドを作る。中身は zoom-to-youtube 第36版の createSlidesDeck・結び ZOOM_ARCHIVE。配置表の無い枚は PNG 1 枚で出す。見本の枚からひな形を足す）。slides__get が layout（with_layout・stale・missing）を返す。スキル v2.2：PNG と一緒に配置表を入れる。試験は test/slides.test.ts。設定の追加 0 個。zoom-to-youtube を先に本番へ出すこと。
 * v1.97.0（2026-11-14 開発部・スライド制作 便2・作る前の 1 枚に Naoki OK 11:35）：思考整理くんの枝に貼った画像をスライドの素材にする。mindmap__get_map の各行に (画像 住所)・「スライドの指示」（種類・参考・デザイン）を出し、戻り値に 画像 の一覧。slides__put_plan で node_ids の枝とその下の枝の画像を、その枚の materials へ自動で入れる（同じ画像を 2 枚に入れない・1 枚 6 つまで）。スキル v2.1：素材は実物を開いて画像そのものを置き、描き直さない。画像は Supabase の公開の置き場 mindmap（画面と同じ住所）。中身は src/mindmap-core.ts・src/slides.ts、試験は test/slides.test.ts。設定の追加 0 個。
 * v1.96.0（2026-11-14 開発部・Naoki「GPTと色々やった結果」10:39 → 1 枚に OK 10:41）：スライド制作スキルを v2 に書き直した（GPT と仕上げた 24・35 枚目のやり方：具体化の手順・字はフォントで組み絵だけ生成・PDF と PNG を描き出して確かめる・見た目の直しは決まりと見本ごと・音声でまとめて直す流れ）。slides__get が見本の画像の住所 anchor_images を返し、slides__start の tone_from で前のデッキの決まりと見本を引き継げる。決まりの上限を 8000 字へ。中身は src/slides.ts、試験は test/slides.test.ts。設定の追加 0 個。
 * v1.95.0（2026-11-14 開発部・Naoki「リマインドきた。これ件名とか、本文に詳細載せたりできる？」09:32）：TaskMaster のリマインドのメールの件名を「【今日から】タスク名」「【期限切れ N 日】タスク名 ほか N 件」にし、本文にタスクごとの中身（プロジェクト・着手と期限・なんのために・完了条件・進め方〈テンプレ付きはテンプレの進め方〉・チェックの済み/未・メモ・リンク）を足した。送るときだけプロジェクトとテンプレを読む。中身は src/task-remind.ts、試験は test/task-remind.test.ts。設定の追加 0 個。
 * v1.94.0（2026-11-13 開発部・スライド制作 便1・作る前の 1 枚に Naoki OK 23:34）：思考整理くんのマップから GPT がスライドを描くための台帳と道具 slides__start・list・get・put_plan・set_tone・put_image（ファイルのまま）・feedback・set_status。台帳は KV の slide_deck:<id>、画像は R2（BACKUP_BUCKET の slides/）で /slides/img/ から読む。スライド制作スキル（手順）は src/slides.ts の SKILL に置き、slides__get が毎回返す。Claude の入口と GPT の入口 /content/mcp の両方に出し、GPT の入口には mindmap__get_map も足した。試験は test/slides.test.ts。設定の追加 0 個。
 * v1.93.0（2026-11-13 開発部・Naoki「リマインドの時間は決めたい。期限超過は 7 時でいい」20:48）：リマインドの見回りを 30 分ごとにした。着手の知らせは TaskMaster で選んだ時刻（remindAt・30 分ごと・空なら 07:00）、期限切れは毎朝 7:00 だけ。同じ枠のものは 1 通。add_task の中身に remindAt を足した。試験は test/task-remind.test.ts。設定の追加 0 個。
 * v1.92.0（2026-11-13 開発部・Naoki「リマインド設定みたいにしておいて、着手の通知と、期限漏れの通知」20:27）：TaskMaster のタスクの「リマインド」（remindStart＝着手日の朝にメール・remindOverdue＝期限を過ぎたら毎朝メール）を見て、毎朝 8:00（日本時間＝UTC 23:00）に 1 通（Resend）。読むのはスイッチの入ったタスクだけ（runQuery）。知らせるものが無い朝は送らない。taskmaster__add_task の中身（AddTaskInput）に remindStart・remindOverdue を足し、セミナーの 構成・告知・スライド は remindOverdue を入れて作る。中身は src/task-remind.ts、試験は test/task-remind.test.ts。記録は task_remind。設定の追加 0 個。
 * v1.91.0（2026-11-13 開発部・セミナー管理の流れ 便3）：日曜 20:00（日本時間＝UTC 日曜 11:00）に、今日から 14 日のセミナーの回ごとの 構成・告知・スライド の期限と済みかどうかを 1 通（Resend・RESEND_TO_EMAIL へ）。回が無い週は送らず「送らなかった」を残す。中身は src/seminar-tasks.ts の buildSeminarMail・runSeminarMail、試験は test/seminar-tasks.test.ts。記録は seminar_mail。設定の追加 0 個（RESEND_* は既存）。
 * v1.90.0（2026-11-13 開発部・セミナー管理の流れ 便2・作る前の 1 枚に Naoki OK 19:02）：毎時 0 分に、コンテンツくんの「セミナー」の回（今日から 60 日先まで）から TaskMaster の「シアラボ｜運営」へ「セミナー｜構成／告知／スライド｜回の題」を入れ（期限は開催日の 3・2・1 日前）、開催日が動いたら期限を写す。Naoki が TaskMaster で動かした期限・済み・消したタスクは触らない。どれを入れたかは KV の seminar_tasks_v1。中身は src/seminar-tasks.ts、試験は test/seminar-tasks.test.ts。記録は seminar_tasks。設定の追加 0 個。
 * v1.89.0（2026-11-13 開発部・X攻略くん note攻略くんからの逆輸入 便4）：xbunseki__get_stock（読むだけ）と xbunseki__put_stock（足すだけ・評価 C・今日・同じ文は足さない・1 回 30 件まで）を足した。X攻略くんの右上「ストック」と同じ形（仮説 hy・ノウハウ kn・評価 grade・フォルダ／評価の変化／リンクは src の sk）。中身は src/xbunseki-core.ts の xbStockOf・xbStockRow、試験は test/xbunseki-stock.test.ts。設定の追加 0 個。
 * v1.84.0（2026-11-12 開発部・note攻略くん 攻略の8段 便5）：notekoryaku__get_moves を足した。note攻略くんの月の方針・コンセプト・ロードマップ・打ち手ごと（列・状態・仮説・お手本・先月の評価・④月の型のマスとその週にコンテンツくんで予約・公開した note の記事・予定と実績）・今月の計画・作るものをまとめて読む（読むだけ）。中身は src/notekoryaku-core.ts の nkMovesOf・nkGoalsOf・試験は test/notekoryaku-moves.test.ts。設定の追加 0 個。
 * v1.83.0（2026-11-12 開発部・Naoki「スワイプくんでお手本を参考にし、AI と連携」）：xbunseki__get_moves を足した。X攻略くんの打ち手ごとに、状態・本数・仮説・お手本（スワイプくん）・その週の評価・その週にコンテンツくんで出した投稿をまとめて読む（読むだけ）。中身は src/xbunseki-core.ts の movesOf・試験は test/xbunseki-core.test.ts。設定の追加 0 個。
 * v1.82.0（2026-11-12 開発部・Naoki「見積もり時間は読み書きできたほうがいいかもね」12:33）：TaskMaster のサブタスクの見積もり時間（est・分）を道具から読み書きできるようにした（画面は taskmaster #38）。list_tasks は各タスクに sub（数・進捗率・見積もりの合計と残り）を足し、with_subtasks: true でサブタスクの中身（id・名前・済み・見積もり・メモの頭）も返す。update_task の subtask_est で見積もりを入れる・消す（決まらないものがあれば何も書かない）。add_task の subtasks で見積もり付きのサブタスクを足す。テンプレと繰り返しの次の回に見積もりを持ち越し、サブタスクのメモは持ち越さない（画面と同じ）。決まりは src/taskmaster-subs.ts。設定の追加 0 個。
 * v1.81.0（2026-11-12 開発部）：content_os__put_images 追加（Claude の入口と GPT の入口 /content/mcp の両方）。GPT が 1600px の図解 4 枚を put_result の base64 で運べず、画像だけ書き戻せなかったため（依頼 0e9b6b54）。_meta の openai/fileParams で ChatGPT から { download_url, file_id } を受け、こちらで読んで put-result へ渡し、ドライブへも写す。ステータスは変えない。設定の追加 0 個。
 * v1.80.0（2026-11-12 開発部・Naoki「進めて」12:11）：content_os__put_result で画像を入れた回だけ、Naoki のドライブの「コンテンツくん/月/日付_題/引用図解・サムネ・記事内図解/01.png…」へも写す（X に手で入れるとき、ファイル選択から直接選べるように）。書くのは zoom-to-youtube 第27版の ArchiveApi.saveContentImages（ふだんの Google の許可をそちらが持つため。共通のサービスアカウントは個人のドライブに置けない）。写しの結果は戻り値の drive。失敗しても書き戻しは止めない。zoom-to-youtube を先に本番へ出すこと。設定の追加 0 個。
 * v1.79.0（2026-11-10 開発部・Naoki「直して」22:22）：見る相手の記事の種類を「メンシプにつながっていればメンシプ」を先に見る形にした（単品でも買えるメンシプ記事が有料に入っていた。Naoki が限界読書の 10 月を手で数えた形に合わせた）。自分の記事は今のまま。進み具合に数え方の版（rule: 2）を持たせ、版が上がったら済みの印を消して数え直す（空の欄だけ埋める決めは同じ）。設定の追加 0 個。
 * v1.78.0（2026-11-10 開発部・note攻略くん 作業 73・Naoki「OK」21:41）：見る相手（自分以外）の月の数字とスワイプ候補。cron の 30 分ごと（15 分・45 分）に 1 人ずつ、note の公開の記事一覧（ログイン不要）を読み、na_obs の種類ごとの [本数, スキ] とフォロワー数（前の月の行だけ）を空のときだけ埋め、近い 10 本のスキの真ん中の 1.2 倍以上を na_picks へ（同じ記事は触らない）。対象は初回 2026-08〜10・以後は毎月 2 日から前の月。進み具合は保管庫 notekoryaku/others-state.json、記録は cron-log の notekoryaku_others。道具 notekoryaku__others（様子を見る・1 人ぶん手で進める）。分析の文・評価・メンシプ人数には書かない。src/notekoryaku-others.ts・src/notekoryaku-core.ts（計算）・試験 test/notekoryaku-others-core.test.ts。表は作業 73（Naoki が貼る）。設定の追加 0 個。
 * v1.77.0（2026-11-10 開発部・note攻略くん 作業 72 の続き）：notekoryaku__put_articles が受けるのを views（記事の印 → 全体ビュー）だけにした。Chrome の道具が 1 回に返せる文字が約 1000 字で、全記事の題まで運べなかったため。題・公開日・値段・メンシプ・スキ・コメントは道具が note の公開の記事一覧（ログイン不要）から取る。judge を省いた初回（note から入れた記事がまだ無い）は全部を判定する。設定の追加 0 個。
 * v1.76.0（2026-11-10 開発部・note攻略くん 作業 72・Naoki「OK」20:55）：notekoryaku__put_articles 追加（Claude の入口だけ）。毎月 2 日の予約が Naoki の Chrome で読んだ note の全記事（題・公開日・値段・メンシプ・全体ビュー・スキ・コメント）を受け、na_articles を note_key で 1 本 1 行に入れ直し、取った日の合計を snaps に足す。公開日の近い前後 10 本のスキの真ん中より 1.2 倍以上の記事にスワイプ候補の印 pick（判定は judge の範囲だけ・Naoki が入れた／見送ったものは残す）。スワイプくんへは入れない。計算は src/notekoryaku-core.ts・試験は test/notekoryaku-core.test.ts。列は作業 72（Naoki が貼る）。設定の追加 0 個。
 * v1.75.0（2026-11-10 開発部・型の持ち帰り 便1 の続き）：content_os__save_template に revise_id（今ある型の改訂案を候補で出す。採用は Naoki が画面で押す）と made_in（どこで作ったか）を足し、説明に「データベースの道具で型を直接書き換えない」「作るものの名前をパターン名にしない」を書いた。口は content-os の save-template、表は content_templates に replaces_id・made_in を足した。設定の追加 0 個。
 * v1.74.0（2026-11-10 開発部・型の持ち帰り 便1）：content_os__list_templates（型を読む）と content_os__save_template（Naoki が成果の出た投稿のチャットで「型にして」と言ったとき、型・依頼パターンを候補として書き込む。新しいものは必ず候補・候補でない型は書き換えない・なぜ効いたかは必須）。Claude の入口と GPT の入口 /content/mcp の両方に出す。口は content-os の /api/internal/save-template・list-templates、表は content_templates に status・why・source_post_id・made_by を足した。設定の追加 0 個。
 * v1.73.0（2026-11-10 開発部・コンテンツくんの予約）：30 分ごとの見回り content_schedules（content-os の /api/internal/run-schedules を叩く。送信済みの投稿の X の住所を残し、予約の依頼＝未着手・引用元待ちを Buffer に入れる。X引用は引用元の住所が入ってから retweet つきで入れる）と、手で 1 回動かす content_os__run_schedules（Claude の入口だけ）。表は作業 71。設定の追加 0 個。
 * v1.72.0（2026-11-10 開発部・コンテンツくんの依頼）：content_os__list_requests（チェックで作られた依頼を、もとの投稿と依頼の型つきで読む）と content_os__put_result（初稿・画像を書き戻す。画像は content-os が置き場 contentos の requests/ へ入れる）。ChatGPT の予定タスク用に、この 2 本と content_os__get_post・ai_log__add だけを出す入口 /content/mcp を足した（/anken/mcp と同じ門の形・認証も同じ）。中身は src/tools-content-requests.ts、口は content-os #67。表は作業69。設定の追加 0 個。
 * v1.71.0（2026-11-07 開発部・マーケくんのチャット C1）：B（マーケくん）のチャットでメッセージから TaskMaster にタスクを足す口 TaskmasterWriter（add だけ・サービスの結びでだけ呼べる・外からは呼べない）。道具 taskmaster__add_task と同じ handleTaskmasterAddTask を通すだけで、書き方は持たない。足せるのは題・期限・元のメッセージへ戻る住所 1 本（AddTaskInput に links を足した。道具からは渡さない）。読む口 TaskmasterReader は読むだけのまま。src/taskmaster-writer.ts（口）と src/taskmaster-writer-core.ts（引数の確かめ）、試験は test/taskmaster-writer.test.ts。設定の追加 0 個。
 * v1.70.0（2026-11-06 開発部・AI チャットの目次 2 便）：anken__get_chat（全文を往復の範囲で読む）と anken__put_chat_index（要約と往復ごとの題・札・1 行だけを書く・全文は書き換えない）を追加。全文はシアニンパネルが案件くんの /api/chats で入れる（Claude が書き写さない）。anken__list_chats に目次の有無。設定の追加 0 個。
 * v1.69.0（2026-11-06 開発部・AI チャットの目次）：anken__put_chat（クライアントの ChatGPT・Claude の共有リンクを Claude が Naoki の Chrome で読み、要約・目次・各回の全文を ak_chats に書く・同じ共有リンクは上書き・伏せ字）と anken__list_chats を追加。表 ak_chats を足した（SQL は Naoki が貼る）。設定の追加 0 個。
 * v1.68.0（2026-11-06 開発部・UTAGE 解約の便 U1「UTAGE の写し」）：UTAGE の中身（ファネル・ページ・シナリオとメッセージ・LINE・読者・イベント・会員サイト・商品・売上）を UTAGE の MCP の読む道具で全部読み、保管庫の utage-archive/ に写す。毎晩 JST 3 時台に新しい回を始め、cron の 15 分ごとに少しずつ進める（cron-log の utage_archive・動いた回だけ記録）。AI が読む形：棚ごとの読み物（Markdown）・品目の一覧・ページやメールの文だけを抜いたもの。道具 utage_archive__status・run・read・search・get。個人の情報は raw にだけ置き、道具には数しか出さない。マーケくんからは UtageReader の archive_* で読む。src/utage-archive.ts・src/tools-utage-archive.ts・src/utage-reader.ts・src/cron-log.ts。試験は test/utage-archive.test.ts。設定の追加 0 個（UTAGE_MCP_TOKEN・BACKUP_BUCKET は既存）。Naoki OK 2026-11-06 19:47・19:56。
 * v1.67.0（2026-11-06 開発部・haAku 13 週の統合 ②）：haAku__get_home の取り組みの行動の率を「帯が今週にかかる未達成のステップと今週に達成したステップ」のタスクだけで数える（week_steps・action_note・all_tasks_total）。成果の率は持ち主の KPI だけ・見るだけの KPI（取り組みの新しい欄 viewKpiIds）は view_kpis に出すが数えない。preview_management_changes の取り組みが viewKpiIds を受ける。haAku の src/lib/homeProgress.js と同じ計算。src/haaku-home.ts・src/haaku-home-store.ts・src/haaku-initiatives.ts・src/haaku-ai-changes.ts・src/haaku-plan-summary.ts（doneAt を読む）・src/tools-haaku-home.ts・src/tools-haaku-write.ts。試験は test/haaku-home.test.ts・test/haaku-initiatives.test.ts。
 * v1.66.0（2026-11-03 開発部・コンテンツ担当の申し送り 4）：note__counts 追加（シアニンの note の日ごとのフォロワー数とメンシプ人数）。毎朝 JST 07:30 に note の /api/v2/creators/shia2n を読み、保管庫の note-counts/日付.json に残す（cron-log の note_counts）。メンシプ人数が note から取れない日は haAku の KPI「メンシプ在籍数」の値を出どころつきで返す。src/note-counts.ts・src/index.ts・src/cron-log.ts・src/version.ts。試験は test/note-counts.test.ts。設定の追加 0 個（BACKUP_BUCKET は既存）。
 * 2026-12-06 開発部（統括依頼：Whimsical の過去のマインドマップを移す）：mindmap__create_map に source（移し元）を足した（AI の印を付けない・枝 3000 本・20 万字まで）。mindmap__move_map を足した（あとでフォルダを振り分けるため・3 分以内に保存されたマップは動かさない・版が同じ行だけ書く）。設定の追加 0 個。
 * v1.65.0（2026-11-03 開発部・コンテンツ担当の申し送り 3）：思考整理くんの道具を 3 つ足した。mindmap__move_branch（Claude が足した (AI) の枝だけを同じマップの別の枝の下へ動かす）・mindmap__set_table（マップをそのフォルダの中の表へ入れる。mm_settings の trows。3 分以内に画面で保存された設定には書かない・読んだときの updated_at の行だけ書く）・mindmap__delete_map（confirm が無ければ下見だけ。Naoki の「消してよい」のあと confirm: true）。mindmap__create_map に table を足した。決め方は src/mindmap-core.ts の moveNode・findTable・putTrow、試験は test/mindmap-core.test.ts。設定の追加 0 個。
 * v1.64.0（2026-11-03 開発部・コンテンツ担当の申し送り 2）：mindmap__get_map の map_id に、共有リンク（https://mindmap.shia2n.jp/s/共有の印）とマップの住所（/m/番号）も渡せるようにした。共有の印は mm_maps の share_token を Naoki の行の中だけで引く。読むだけ。src/mindmap-core.ts の parseMapRef・src/tools-mindmap.ts・src/version.ts。試験は test/mindmap-core.test.ts。設定の追加 0 個。
 * v1.63.0（2026-11-02 開発部・経理系の依頼 1 便 4）：zoom_archive__search（録画を探す・多くても 50 件・文字起こしの中の言葉でも）と zoom_archive__delete（R2 から 1 本消す・confirm が無ければ下見だけ）を足した。zoom_archive__list は既定で数と失敗だけを返す（include_rows で全部の行）。中身は zoom-to-youtube 第21版の ArchiveApi が持つ。src/tools-zoom-archive.ts のみ。設定の追加 0 個。zoom-to-youtube を先に本番へ出すこと。
 * v1.62.0（2026-11-02 開発部・経理系の依頼 1 便 1）：zoom_archive__list 追加（Zoom の録画の自動保管の一覧。録画ごとに R2・YouTube・Zoom から消したか・名前の付け方を並べ、失敗は別の欄で返す）。中身は zoom-to-youtube 第18版の ArchiveApi（RPC）が持ち、こちらはサービスの結び ZOOM_ARCHIVE で呼ぶだけ。src/tools-zoom-archive.ts・wrangler.jsonc の services。設定の追加 0 個（合言葉は要らない）。zoom-to-youtube を先に本番へ出すこと。
 * v1.61.0（2026-11-02 開発部・経理系の依頼 2）：sales_manager__set_paid_date 追加（入金済みの行に入金日だけを入れる・直す。入金済みの印と金額には触らない。未入金は not_paid で断る）。書き方は sales-manager 側の POST /api/sm-set-paid-date が持つ。src/tools-sales-manager-payments.ts のみ。設定の追加 0 個。
 * v1.60.0（2026-10-31 開発部）：毎日の控えの外す一覧に members_decrypted を足した（10/30 に旧の members を閉じて読みの許可を外したため、10/31 の控えが 403 で 1 件落ちていた）。src/cron-backup.ts・src/version.ts。設定の追加 0 個。
 * v1.59.0（2026-10-28 開発部・すでに生徒に開いている 2 本の穴）：①毎日の控えに Firestore の利用者（users の表の段をまるごと・ポータルの利用区分）を足した（cron-backup.ts）。②学ぶくんの mn_view_logs（生徒の進み具合・連続日数のもと）を外す一覧から戻した（Naoki「OK」08:46）。③munikis__restore_test に source: "firestore"（table は users だけ）。試しの置き場 users_restore_test に書き戻して数え、数えたら消す（src/restore-firestore.ts・試験は test/restore-firestore.test.ts）。設定の追加 0 個。
 * v1.58.0（2026-10-28 開発部・先行の 3 人の入口）：gate__bind_login 追加（tools-gate.ts・決め方は src/gate-bind.ts・試験は test/gate-bind.test.ts）。登録のメールと違う Google で入る会員の、その Google のログインの番号を Firebase から引き、会員の行の空の auth_uid に書く（1 人につき Google 1 つ・埋まっている行とほかの会員が持つ番号には書かない・下見が既定）。統括の依頼 2026-10-28 00:05・Naoki「OK」00:34。設定の追加 0 個。
 * v1.57.0（2026-10-27 開発部）：門番が通すとき、プレミアムの契約がある人の Firestore の paymentStatus を管理者の鍵で premium に合わせる（本人は Firestore の決まりで premium にできなくなったため）。下げる書き込みはしない。返す JSON に premium_sync
 * v1.56.0（2026-10-27 開発部）：記録くんの daily_logs を毎日の控えに戻した（外す一覧から 1 行消した。13 本 → 12 本）。src/cron-backup.ts・src/version.ts・src/index.ts。設定の追加は 0 個
 * v1.55.0（2026-10-27 開発部・権利の整理）：門番 POST /gate/resolve の答えに apps（その人が開けるもの）を足した。権利 × 開くもの の対応表 member_access（作業 47・29 行）を、その人の権利で引いて返す。表が読めないときは apps を null にし、入場の判定と entitlements は変えない。gate の版は v1.3.0。設定の追加 0 個。
 * v1.54.0（2026-10-27 開発部・穴をふさぐ）：つなぐ（同意）の画面 /authorize に Google のログインを置き、Naoki 本人（NAOKI_UID か MCP_DEFAULT_USER_ID）のときだけ「つなぐ」を通す（auth-handler.ts）。それまでは住所を知っている人なら誰でも「許可する」を押せ、Naoki として全部の道具を使えた。あわせて、つなぎ先と戻り先が登録どおりかを画面を出すときと押したときの両方で確かめ、断るときも知らない住所へは飛ばさない。すでにつながっている Claude（発行済みの札）には触らない。戻り先は claude.ai・claude.com・chatgpt.com・chat.openai.com・localhost だけ（足すのは任意の設定 MCP_ALLOWED_REDIRECT_HOSTS）で、画面に戻り先の住所を出す。札はログインから 10 分以内のものだけ受ける（ほかのアプリの札の流し込みを防ぐ）。この形でつないだ許可には metadata.login="firebase" を付ける。直す前に他人がつないでいないかを見る道具 mcp_auth__connections（読むだけ）と、1 本だけ切る mcp_auth__revoke（下見が既定）を足した（tools-mcp-auth.ts・Claude の入口だけ。GPT の入口には出さない）。試験は test/auth-handler.test.ts と test/mcp-auth.test.ts。必須の設定の追加 0 個。
 * v1.53.0（2026-10-26 開発部・note攻略くん 4便目）：note攻略くんのレポートに haAku の「メンシプ在籍数」を月ごとに出す受け口 GET /notekoryaku/members（notekoryaku-members-http.ts・note攻略くんの住所から開いた画面で Naoki 本人の Firebase ログインのときだけ・読むだけ）。今年と去年の日ごとの記録から月ごとの最新の値（haAku の「最新」の集計と同じ）と、KPI の目標・KGI の目標を返す。読めなかったときは空でなく理由を返す。試験は test/notekoryaku-members.test.ts。設定の追加 0 個。
 * v1.52.0（2026-10-26 開発部・note攻略くん 3便目）：TaskMaster へタスクを送る受け口 /xkoryaku/tasks を、note攻略くんの住所（https://note-koryaku.shia2n.jp）から開いた画面からも呼べるようにした。返す先（Access-Control-Allow-Origin）は呼んできた住所。Naoki 本人の Firebase ログインのときだけ・送る中身の決まりは同じ。変えたのは src/xkoryaku-task-http.ts と試験と src/version.ts のみ。設定の追加 0 個。
 * v1.51.0（2026-10-26 開発部・X攻略くん 5便目）：xbunseki__get_week がその回のアナリティクスのスクショの住所（xa_weeks.shots・作業 40）を「スクショ」として返す。列がまだ無いとき・0 枚のときは出さない。設定の追加 0 個。
 * v1.48.0（2026-10-26 開発部・X攻略くん 2便目）：xbunseki の道具が打ち手を返すとき、見込み（xa_items.grade・A・B・C・作業 35）が入っていれば「見込み」として添えるようにした。列が無いあいだは何も添えない。設定の追加 0 個。
 * v1.45.0（2026-10-26 開発部・AI の利用ログ）：ai_log__add（役割・使った場所・要件を受け取り、日本時間の時刻を付けて 1 件残す）と ai_log__list（日本時間の from〜to・最大 31 日で、一覧と日ごと・役割ごと・場所ごとの回数。読むだけ）。置き場は Supabase の新しいテーブル ai_log（sql/ai_log.sql・RLS あり・ブラウザからは読めない）。GPT の入口 /anken/mcp には ai_log__add だけを足した。中身は src/tools-ai-log.ts と src/ai-log-core.ts（計算だけ）、試験は test/ai-log-core.test.ts。依頼 https://www.notion.so/4059c6c1c43981ec88d5cfdedb66132a。設定の追加 0 個（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v1.42.0（2026-10-25 開発部・週間レポートの口 便 3）：案件くんの次の MTG を予定表から取る。haAku につないだ非公開アドレス（メイン・UTAGE）を読み、予定の名前に案件名と「定例」の両方が入る次の回（動かした回は動かした時刻）を使う。見つからない案件は今までどおり記録から AI が書いたもの。anken__get_home の 次のMTG.when と 元、anken__list_cases の 次のMTG と 次のMTGの元・予定表、期限の無い候補の仮の期限（add_candidates・ai_update_case）、ai_update_case が書く次の MTG の日時、ai_case_context の 予定表の次の定例 に使う。今ある欄の名前と型は変えていない。予定表を何日分も 1 回で読む eventsOnDays・fetchEventsOnDays を src/ical-day.ts に足した（1 日分の eventsOnDay は読み方の部品を分けただけで動きは同じ）。中身は src/anken-calendar.ts、試験は test/anken-calendar.test.ts。依頼 https://app.notion.com/p/4049c6c1c439810e9935de14c976bf39。設定の追加 0 個。
 * v1.41.0（2026-10-25 開発部・週間レポートの口 便 1）：haAku__get_day_records の done と remaining の各タスクに、TaskMaster の時間帯 group_id と group_title（app_data/groups の題名）を足した。今ある欄の名前と型は変えていない。毎日組む記録にも入る。時間帯の欄が無い前の記録には、読むときに今のタスク（tm_tasks の groupId）から付け、記録は書き換えない（groups_note に件数）。中身は src/haaku-day-record.ts の groupsMapOf・fillGroups、試験は test/haaku-day-record.test.ts。依頼 https://app.notion.com/p/4049c6c1c439810e9935de14c976bf39。設定の追加 0 個。
 * v1.40.0（2026-10-24 開発部・思考整理くんの新しいマップ）：mindmap__create_map 追加（統括の依頼・Naoki「OK」19:56）。名前・フォルダ（名前か id・「未分類」も可）・最初の枝（省略可・mindmap__add_branches と同じ書き方で、足した枝は by: "ai"）を渡すと mm_maps に 1 行足す。書く欄と値は画面の「新しいマップを作る」（antoshia2n/mindmap の src/lib/api.js の createMap）と同じで、フォルダの中の表（mm_settings の trows）には入れない（拡張機能のパネルと同じ）。同じフォルダに同じ名前のマップがあれば作らずにそれを返す・フォルダの設定が読めなければ作らない。中身は src/tools-mindmap.ts と src/mindmap-core.ts の newMapTree・試験は test/mindmap-core.test.ts。設定の追加 0 個。
 * v1.39.0（2026-10-24 開発部・X分析くんの行動の項目）：xbunseki__get_week の「行動」を、その回の行動の項目（xa_weeks.act_goals.items・自分で足し替える）ごとに返す。確かめる仮説の文も付ける。項目に無い記録も落とさず出す。打ち手にメモ（xa_items.memo・作業 34）があれば「メモ」で返す。中身は src/xbunseki-core.ts の normItems・itemsFor・actsSummary。設定の追加 0 個。
 * v1.38.0（2026-10-24 開発部・X分析くんの行動の記録）：xbunseki__get_week が「行動」も返す（X分析くんパネルで押した他人の引用・セルフ引用・リプの数・1 日の目標・達成・日ごと・相手ごと）。読むのは xa_acts と xa_weeks.act_goals（作業 33）。表がまだ無いときは行動だけ null。xa_weeks は列を名指しせず * で読む。中身は src/xbunseki-core.ts の weekDays・goalsFor・actsSummary。設定の追加 0 個。
 * v1.37.0（2026-10-23 開発部・X分析くん）：X分析くん（x-koryaku.shia2n.jp）の道具 5 本。xbunseki__list_weeks・xbunseki__get_week（方針・タイムライン・全体の仮説・自分の数字・相手ごとの評価と 5 つの層・この回の仮説）・xbunseki__get_account（基本情報・ラベル・回ごとの記録・根拠の打ち手）・xbunseki__get_strategy（層ごとに 分析→仮説→戦略→計画）・xbunseki__put_metrics（自分の数字だけを写す。層・分析結果・仮説には書かない）。読み書きは Supabase の xa_weeks・xa_obs・xa_accounts・xa_items を Naoki の user_id だけに絞る。中身は src/tools-xbunseki.ts と src/xbunseki-core.ts・試験は test/xbunseki-core.test.ts。設定の追加 0 個（SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY は既存）。
 * v1.36.0（2026-10-23 開発部・Naoki のメモ）：案件の事前メモ（mtg）の中に Naoki のメモ（memo・memo_at）を持つ。案件くんのホームで Naoki が書く。anken__ai_update_case は事前メモを書き直してもこのメモを残す。anken__get_home・anken__list_cases・anken__ai_case_context がメモを返す（AI は優先の前提として読むだけ）。設定の追加 0 個。
 * v1.35.0（2026-10-22 開発部・案件シートを画面へ）：案件くんの画面から案件シートを読む・足す受け口 /anken/sheet（案件くんの住所だけ・Firebase のログインで Naoki 本人だけ）。道具 anken__sheet_read を追加（タブごとの行・言葉で絞れる）。anken__sheet_read と anken__sheet_add_links を GPT の入口にも出した。シートを読む・足す部分は src/anken-sheet-io.ts にまとめた。設定の追加 0 個。
 * v1.34.0（2026-10-22 開発部・案件シート）：anken__sheet_add_links を追加（案件シートのタブにリンクを行として足す。列は見出しで見分け、無いタブは作る。同じリンクは足さない。src/anken-sheet.ts）。書き込みは既にあるシート用の署名（スプレッドシートの範囲）を使い、相手のシートにその署名の宛先を編集者として共有しておく。設定の追加 0 個。
 * v1.33.0（2026-10-22 開発部・根拠の言葉）：anken__ai_update_case の根拠の言葉を、議事録の先頭の行や最初に拾った言葉ではなく、やることの名前にいちばん近い行から選ぶ（src/anken-quote.ts）。示された原文（origin_quote・quote）があればこれまでどおりそれを使う。候補箱へ入れる道具と対応記録の道具の説明に「チャットで済ませる作業は候補箱に入れない」を足した（#82）。設定の追加 0 個。
 * v1.14.0（2026-10-13 開発部）：haAku のマスの着手日（startDate）を、結んだ TaskMaster のタスクの startDate へ写す（期限の写し 1.13.0 と同じ 4 つの決まり・記録は os_task_deadline_sync_v1 の starts に別に持つ・1 タスクへの書き込みは期限と合わせて 1 回）。承認の流れの kind milestone に notes（文章）と links（[{title,url}]）を足した。着手日は画面が書き、AI が期限を着手日より前にする変更は断る。get_management_overview のマスに start_date・notes・links。欄の名前は統括の 1 枚（https://www.notion.so/3f79c6c1c43981b6bdffde986b9e0c04）で決めたもの。設定の追加 0 個。
 * v1.13.0（2026-10-13 開発部）：haAku のマスの期限を、結んだ TaskMaster のタスクの期限（deadline）へ写す（依頼 https://www.notion.so/3f79c6c1c43981448625fbcf4ebde941）。決まりは 4 つ：空か前回写した日のままのタスクだけ写す・Naoki が入れた日は上書きしない・マスの期限が空になったら写した日のままのものだけ空に戻す・結びを外したら期限は触らず写した記録だけ消す。写した記録は haAku の側（os_task_deadline_sync_v1）に持ち、TaskMaster には deadline の 1 欄だけを読んだ版を条件に書く（値が変わらなければ書かない）。結んだタスクだけを id で読む（30 分ごとに全部読むと無料枠を超えるため）。動く時は haAku__link_tasks の直後・30 分ごと（0,30 の枠）・手で呼ぶ haAku__sync_task_deadlines（dry_run で見るだけ）。記録は haaku_deadline。中身は src/haaku-deadline-sync.ts・試験は test/haaku-deadline-sync.test.ts。設定の追加 0 個。
 */
import { APP_VERSION } from "./version.js";
export { TaskmasterReader } from "./taskmaster-reader.js";
export { UtageReader } from "./utage-reader.js";
export { SalesWriter } from "./sales-writer.js";
export { TaskmasterWriter } from "./taskmaster-writer.js";
export { SkillsReader } from "./skills-reader.js";
export { OfficialGate } from "./official-gate.js"; // v1.121.0：外向けの窓口（shia2n-mcp-official）が人と権利を確かめる口
import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler } from "agents/mcp";
import { registerPayKunTools } from "./tools-pay-kun.js";
import { registerTaskmasterTools } from "./tools-taskmaster.js";
import { registerSalesManagerTools } from "./tools-sales-manager.js";
import { registerSalesManagerPaymentTools } from "./tools-sales-manager-payments.js";
import { registerZoomArchiveTools } from "./tools-zoom-archive.js";
import { registerUtageArchiveTools } from "./tools-utage-archive.js";
import { tick as utageArchiveTick } from "./utage-archive.js";
import { registerSalesManagerLedgerTools } from "./tools-sales-manager-ledger.js";
import { registerContentOsTools } from "./tools-content-os.js";
import { registerContentRequestTools, registerContentFileTool } from "./tools-content-requests.js";
import { callContentOsInternalApi } from "./tools-content-os.js";
import { registerContentSheetTools } from "./tools-content-sheet.js";
import { registerRuminPlanTools } from "./tools-rumin-plan.js";
import { registerRuminDocTools } from "./tools-rumin-doc.js";
import { registerInboxReviewTools } from "./tools-inbox-review.js";
import { registerHaakuTools } from "./tools-haaku.js";
import { handleHaakuHumanApproval } from "./haaku-human-approval.js";
import { handleHaakuTaskLinks, TASK_LINKS_PATH } from "./haaku-task-link-http.js";
import { handleSlidesPick, SLIDES_PICK_PATH } from "./slides-pick-http.js";
import { handleMarkeAsset, MARKE_ASSET_PATH } from "./marke-assets.js";
import { registerShotTools } from "./tools-shots.js";
import { handleXkoryakuTasks, XKORYAKU_TASKS_PATH } from "./xkoryaku-task-http.js";
import { handleNotekoryakuMembers, NOTEKORYAKU_MEMBERS_PATH } from "./notekoryaku-members-http.js";
import { handleAnkenSheet, ANKEN_SHEET_PATH } from "./anken-sheet-http.js";
import { registerKnowledgeTagTools } from "./tools-knowledge-tag.js";
import { registerManabuTools } from "./tools-manabu.js";
import { registerManabuSeminarTools, putSeminar, type PutSeminarArgs } from "./tools-manabu-seminar.js";
import { registerManabuEnrollmentTools } from "./tools-manabu-enrollment.js";
import { registerShiaraboTools } from "./tools-shiarabo.js";
import { registerMembersTools } from "./tools-members.js";
import { registerMunikisTools } from "./tools-munikis.js";
import { AuthHandler } from "./auth-handler.js";
import { handleTaskmasterTasks, handleTaskmasterAddTask, handleTaskmasterUpdateTask, handleTaskmasterCreateProject, handleTaskmasterDeleteProject, handleTaskmasterDiag } from "./taskmaster.js";
import { handleDiag } from "./diag.js";
import { handlePlaceCheck } from "./place-check.js";
import { handleScheduled } from "./cron-neta-mail.js";
import { handleUtagePolling } from "./cron-utage-polling.js";
import { handleUtageBackfill } from "./handle-utage-backfill.js";
import { handleUtageDiag } from "./handle-utage-diag.js";
import { handleGateResolve, handleGateAttempts, handleGateDiag } from "./gate.js";
import { runAndRecord, recordSkipped, readAllRuns, appendRun } from "./cron-log.js";
import { handleContentOsMetricsSync } from "./cron-contentos-metrics.js";
import { handleHaakuFill } from "./cron-haaku-fill.js";
import { snapshotWeekly } from "./haaku-home-store.js";
import { syncTaskDeadlines } from "./haaku-deadline-sync.js";
import { buildDayRecord, yesterdayJst } from "./haaku-day-record.js";
import { getFirestoreToken } from "./taskmaster.js";
import { handleShiaraboMtgSync } from "./cron-shiarabo-mtg.js";
import { handleConsultManagerIntake, handleConsultManagerIntakeHttp } from "./cron-consult-manager-intake.js";
import { runBackupSlot } from "./cron-backup.js";
import { runSeminarTasks, runSeminarMail, describe as describeSeminarTasks } from "./seminar-tasks.js";
import { runTaskRemind } from "./task-remind.js";
import { registerSlideTools, handleSlideImage, IMG_PATH as SLIDE_IMG_PATH } from "./slides.js";
import { registerRestoreTools } from "./tools-restore.js";
import { registerTsumiageTools } from "./tools-tsumiage.js";
import { registerEvolabTools } from "./tools-evolab.js";
import { registerBTools } from "./tools-b.js";
import { registerGithubTools } from "./tools-github.js";
import { registerMoneyTools } from "./tools-money.js";
import { registerGateTools } from "./tools-gate.js";
import { registerInspectTools } from "./tools-inspect.js";
import { registerImpactTools } from "./tools-impact.js";
import { registerLineInboxTools } from "./tools-line-inbox.js";
import { registerMindmapTools } from "./tools-mindmap.js";
import { registerNoteCountTools, recordNoteSnap } from "./note-counts.js";
import { registerNotekoryakuTools } from "./tools-notekoryaku.js";
import { registerNotekoryakuOthersTools, othersTick } from "./notekoryaku-others.js";
import { registerSozaiTools } from "./tools-sozai.js";
import { registerAnkenTools } from "./tools-anken.js";
import { registerXbunsekiTools } from "./tools-xbunseki.js";
import { registerAiLogTools } from "./tools-ai-log.js";
import { runAllWaiting } from "./manager-run.js";
import { sleepStaleChats, closeLongAsleep, completeIdleWorks } from "./manager-store.js";
import { KAIZEN_WORK } from "./manager-kaizen.js";
import { syncFromTaskmaster } from "./manager-folders.js";
import { runKaizen } from "./manager-kaizen.js";
import { registerManagerTools } from "./tools-manager.js";
import { registerBrainTools } from "./tools-brain.js";
import { handleManager, MANAGER_PATH } from "./manager-http.js";
import { exportNotebook, syncAllDecisionTasks } from "./manager-links.js";
import { registerSkillsTools } from "./tools-skills.js";
import { registerMcpAuthTools } from "./tools-mcp-auth.js";
import { registerMoreTools } from "./tools-more.js"; // v1.158.0：奥の口
import { registerVoiceTools, handleVoice, isVoiceHost } from "./voice.js"; // v1.160.0：声を作る道具
import { handleLineWebhook, cleanupLineInbox } from "./line-inbox.js";

export interface Env {
  // Core
  MCP_SERVER_SECRET: string;
  MCP_DEFAULT_USER_ID: string;
  // OAuth
  OAUTH_KV: KVNamespace;
  // データの控えの置き場（R2）。wrangler.jsonc の r2_buckets で結び付ける
  BACKUP_BUCKET: R2Bucket;
  // v1.155.0：マーケくんのファイル置き場（実績・メディアの画像を読むだけ）。wrangler.jsonc の r2_buckets で結び付ける
  MARKE_BUCKET?: R2Bucket;
  // v1.160.0：声を作る中身（voice.ts の ENGINES の名前・省略は google）。wrangler.jsonc の vars で替える
  VOICE_ENGINE?: string;
  // 2026-11-02：zoom-to-youtube の録画の一覧（ArchiveApi・RPC）。wrangler.jsonc の services で結び付ける
  ZOOM_ARCHIVE?: {
    list(opts?: { include_rows?: boolean }): Promise<unknown>;
    search(q: Record<string, unknown>): Promise<unknown>;
    remove(recId: string, confirm: boolean): Promise<unknown>;
    // v1.80.0：コンテンツくんの依頼の画像をドライブへ写す（zoom-to-youtube 第27版）
    saveContentImages?(input: { post_id: string; title: string; date?: string | null; sub: string; images: { url: string; mime?: string }[] }): Promise<unknown>;
    // v1.98.0：スライドの台帳の配置表から Google スライドを作る（zoom-to-youtube 第38版）
    createSlidesDeck?(input: { title: string; slides: { items: unknown[] }[]; templates?: { items: unknown[] }[] }): Promise<unknown>;
    // v1.123.0：ドライブの画像 1 枚をファイルの番号から読む（zoom-to-youtube 第56版）
    readDriveImage?(fileId: string): Promise<unknown>;
  };
  // Zeus
  ZEUS_API_BASE: string;
  ZEUS_INTERNAL_SECRET: string;
  ZEUS_EXTERNAL_SECRET: string;
  // Zeus 同期 Worker（zeus-worker）
  // 2026-08-03：Cron Triggers 上限のため zeus-worker 側 cron を廃止し、
  // 本 Worker の 0,30 cron（UTC 18:00 分岐）から HTTP で起動する。
  ZEUS_WORKER_URL: string;
  ZEUS_WORKER_SECRET: string;
  // Pay-kun
  PAY_KUN_API_BASE: string;
  PAY_KUN_INTERNAL_SECRET: string;
  // ContentOS
  CONTENT_OS_API_BASE: string;
  CONTENT_OS_INTERNAL_SECRET: string;
  // TaskMaster / haAku（Firestore）
  FIREBASE_SA_EMAIL: string;
  CONTENT_SHEET_ID?: string;
  // 2026-09-22 追加：るーみんの YouTube 台本台帳の番号（シークレット。置き場が公開なので vars には書かない）
  RUMIN_SCRIPT_SHEET_ID?: string;
  // 2026-10-03 追加：るーみんの YouTube 企画・制作シートの番号（シークレット。置き場が公開なので vars には書かない）
  RUMIN_PLAN_SHEET_ID?: string;
  SOZAI_SHEET_ID?: string;
  FIREBASE_SA_PRIVATE_KEY: string;
  NAOKI_UID: string;
  // 進化ラボ（公式サイト）。記事を入れる口を叩くため。
  // SITE_API_BASE は省略可（省略時は evolab.shia2n.jp）。
  // SITE_INGEST_SECRET は shia2n-site 側に入れたのと同じ値。
  SITE_API_BASE?: string;
  SITE_INGEST_SECRET?: string;
  // 2026-10-08 追加：UTAGE の代わり（B）の AI の入口を呼ぶ（tools-b.ts）。
  // B_MCP_URL は省略可（省略時は utage-alt-demo の /mcp）。B_MCP_SECRET は B の MCP_SECRET と同じ値（秘密の値）。無いと b__* は止まる
  B_MCP_URL?: string;
  B_MCP_SECRET?: string;
  // 2026-10-05 追加：開発部がプルリクを作る鍵（GitHub の細かく絞れる鍵。秘密の値）。無いと github__* は止まる
  GITHUB_TOKEN?: string;
  // 2026-10-10 追加：db__impact が非公開のリポジトリを読むだけの鍵（GitHub の細かく絞れる鍵・全リポジトリの中身を読むだけ・秘密の値）。
  // 無ければ GITHUB_TOKEN で試す。書く鍵の範囲を広げないために分けた
  GITHUB_READ_TOKEN?: string;
  // 書いてよいリポジトリ（カンマ区切り）。省略時は antoshia2n/content-os だけ
  GITHUB_ALLOWED_REPOS?: string;
  // 学ぶくんへセミナーを入れる口（/manabu/put-seminar）専用の合言葉。
  // 受け付けの処理（zoom-to-youtube）の MANABU_PUT_SEMINAR_SECRET と同じ値を入れる。
  MANABU_PUT_SEMINAR_SECRET?: string;
  // Sales Manager
  SALES_MANAGER_API_BASE: string;
  // 2026-08-03：Sales Manager の取得口の合言葉（この用途で新規作成した Secret）。
  // 既存の合言葉は使い回さない（既存の呼び出し元を壊さないため）。
  // 未設定のときは見出しを付けずに従来どおり取得する（移行期間中に止めないため）。
  SALES_MANAGER_INTERNAL_SECRET?: string;
  // 2026-08-12 追加：Cloudflare Access（入口の関門）を機械から通るための
  // サービス用の合言葉。売上管理の住所の手前に関門を置いたため、
  // ブラウザのログインを通らない shia2n-mcp からの呼び出しにはこれが要る。
  // 2 つそろっているときだけ見出しを付ける（片方だけでは通れないため）。
  // 秘密の値なので画面側の Secret で管理する（wrangler.jsonc には書かない）。
  CF_ACCESS_CLIENT_ID?: string;
  CF_ACCESS_CLIENT_SECRET?: string;
  // v0.17.0 追加
  NOTION_TOKEN: string;
  ANTHROPIC_API_KEY: string;
  // v0.20.0 追加（Cron ネタ9本メール）
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL: string;
  RESEND_TO_EMAIL: string;
  // 2026-08-04 追加（ネタ9本メールの入切スイッチ）。
  // "1" のときだけ送信処理を実行する。未設定・空・"1" 以外はすべて停止。
  // 既定を停止側にしているのは、止めたい状態が既定であるべきだから
  // （Secret が消えたり移行に失敗しても、勝手に再開して失敗が再発しない）。
  // 値そのものは秘密ではないが、画面のプレーンテキスト変数は wrangler.jsonc の
  // vars を含むデプロイで上書きされて消えるため、Secret 側で管理する。
  NETA_MAIL_ENABLED?: string;
  // v0.23.0 追加（学ぶくん A）
  YOUTUBE_API_KEY: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  // v0.26.0 追加（会員管理くん Phase 3 ③ UTAGE ポーリング）
  UTAGE_MCP_URL: string;              // https://api.utage-system.com/mcp（v0.27.0 で未使用・後方互換のみ）
  UTAGE_MCP_TOKEN: string;            // v0.27.0 で暫定フォールバック（UTAGE_API_KEY が未設定時のみ）
  MEMBERS_API_BASE: string;           // https://members.shia2n.jp（v0.28.0 で auto-mapping cron でも再利用）
  MEMBERS_INTERNAL_SECRET: string;    // 会員管理くん Cloudflare Secret と同値（v0.28.0 で auto-mapping cron でも再利用）
  // v0.27.0 追加（UTAGE REST API 移行）
  UTAGE_API_KEY: string;              // UTAGE 管理画面で発行した REST API キー
  UTAGE_API_BASE: string;             // https://api.utage-system.com/v1（wrangler vars で設定）
  // v0.29.0 追加（会員管理くん Phase 4 スコープ A members__* 3 本）
  // 2026-08-28 追加（面談の予定をしあらぼ管理へ反映する処理）
  // 面談の予定が入っているカレンダーの住所。省略時は google-calendar.ts の既定値。
  // 秘密の値ではないが、カレンダーを変えるときにここだけで済むように設定にしてある。
  MTG_CALENDAR_ID?: string;
  // v1.16.0 追加（LINE タスク秘書）。2 つとも Cloudflare の Secret。無ければ /line/webhook は 503（眠った状態）
  LINE_CHANNEL_SECRET?: string;
  LINE_CHANNEL_ACCESS_TOKEN?: string;
  // v1.16.0 追加：Workers AI の結び（wrangler.jsonc の ai.binding）。鍵は要らない
  AI?: { run(model: string, input: Record<string, unknown>): Promise<unknown> };
  MEMBERS_INTERNAL_TOKEN: string;     // 会員管理くん Cloudflare Pages 側の MEMBERS_INTERNAL_TOKEN と同値
                                      // MEMBERS_INTERNAL_SECRET とは別 Secret（スコープ分離：漏洩時の被害範囲最小化）
}

// ─────────────────────────────────────────────
// データの控えの発火時刻（2026-08-06 v0.40.0）
//   JST 04:00 に開始し、15 分おきに続きを処理して JST 06:45 で締める。
//   UTC では 19:00 〜 21:45。cron の枠は増やさず既存の 2 本に相乗りする。
// ─────────────────────────────────────────────
function isBackupSlot(utcHour: number, utcMinute: number): boolean {
  if (utcHour === 19 || utcHour === 20) return true;
  if (utcHour === 21 && utcMinute <= 45) return true;
  return false;
}

function isBackupStart(utcHour: number, utcMinute: number): boolean {
  return utcHour === 19 && utcMinute === 0;
}

function isBackupLastChance(utcHour: number, utcMinute: number): boolean {
  return utcHour === 21 && utcMinute === 45;
}

function createMcpServer(env: Env): McpServer {
  const server = new McpServer({ name: "shia2n-mcp", version: APP_VERSION });
  registerPayKunTools(server, env);
  registerTaskmasterTools(server, env);
  registerSalesManagerTools(server, env);
  registerSalesManagerPaymentTools(server, env);
  registerZoomArchiveTools(server, env);
  registerUtageArchiveTools(server, env);
  registerSalesManagerLedgerTools(server, env);
  registerContentOsTools(server, env);
  registerContentRequestTools(server, env);
  registerContentFileTool(server, env);
  registerContentSheetTools(server, env);
  registerRuminPlanTools(server, env);
  registerRuminDocTools(server, env);
  registerInboxReviewTools(server, env);
  registerHaakuTools(server, env);
  registerKnowledgeTagTools(server, env);
  registerManabuTools(server, env);
  registerManabuSeminarTools(server, env);
  registerManabuEnrollmentTools(server, env);
  registerShiaraboTools(server, env);
  registerMembersTools(server, env);
  registerMunikisTools(server, env);
  registerRestoreTools(server, env);
  registerTsumiageTools(server, env);
  registerEvolabTools(server, env);
  registerBTools(server, env);
  registerGithubTools(server, env);
  registerMoneyTools(server, env);
  registerGateTools(server, env);
  registerInspectTools(server, env);
  registerImpactTools(server, env);
  registerLineInboxTools(server, env);
  registerMindmapTools(server, env);
  registerSlideTools(server, env); // v1.94.0：スライドの台帳
  registerShotTools(server, env); // v1.155.0：Dropbox のスクショの仕分け
  registerNoteCountTools(server, env);
  registerNotekoryakuTools(server, env);
  registerNotekoryakuOthersTools(server, env);
  registerSozaiTools(server, env);
  registerAnkenTools(server, env);
  registerXbunsekiTools(server, env);
  registerAiLogTools(server, env);
  registerManagerTools(server, env); // v1.125.0：マネージャーくん（チャットの台帳とピン）
  registerBrainTools(server, env); // v1.130.0：ブレインくん（読む・探す・整える候補。読むだけ）
  registerSkillsTools(server, env); // v1.101.0：スキルの正本を確かめる口
  registerMcpAuthTools(server, env);
  registerVoiceTools(server, env); // v1.160.0：声を作る道具（一覧には出さず奥の口から）
  // v1.158.0：奥の口。毎日は使わない道具を一覧から外し、more__find・more__call から呼ぶ。必ず最後に置く（後から足した道具は一覧に残るため）
  registerMoreTools(server);
  return server;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function isAuthorized(request: Request, env: Env): boolean {
  const authHeader = request.headers.get("Authorization") ?? "";
  return (
    authHeader.startsWith("Bearer ") &&
    timingSafeEqual(authHeader.slice(7), env.MCP_SERVER_SECRET)
  );
}

/**
 * 案件くんだけの入口（/anken/mcp・2026-10-22 開発部）。
 * GPT（ChatGPT のプロジェクト）を案件くんの作業台につなぐため。売上・会員・決済などほかの道具は出さない。
 * 出すのは読む道具と、候補箱・対応記録・リンクの名称を書く道具だけ（取り込み・入れ直し・AI の読み取りの道具は出さない）。
 */
const ANKEN_GPT_TOOLS = new Set([
  "anken__list_cases", "anken__get_home", "anken__search", "anken__links",
  "anken__add_candidates", "anken__log_work", "anken__name_links", "anken__add_period", "anken__remove_period",
  "anken__sheet_read", "anken__sheet_add_links",
]);
function createAnkenMcpServer(env: Env): McpServer {
  const server = new McpServer({ name: "anken-mcp", version: APP_VERSION });
  // registerAnkenTools は server.tool しか使わない。許した名前だけを本物へ渡す
  const gate = { tool: (name: string, ...rest: unknown[]) => (ANKEN_GPT_TOOLS.has(name) ? (server.tool as any)(name, ...rest) : undefined) };
  registerAnkenTools(gate as unknown as McpServer, env);
  // v1.45.0：GPT からも AI の利用ログを書けるように、書く道具 1 本だけを出す（読む道具は出さない）
  const logGate = { tool: (name: string, ...rest: unknown[]) => (name === "ai_log__add" ? (server.tool as any)(name, ...rest) : undefined) };
  registerAiLogTools(logGate as unknown as McpServer, env);
  registerManagerTools(server, env); // v1.125.0：GPT のチャットも台帳に立て、ピンし、ほかのチャットのピンを取ってくる
  return server;
}

/**
 * コンテンツくんの依頼だけの入口（/content/mcp・2026-11-10 開発部・v1.72.0）。
 * ChatGPT の予定タスクを、コンテンツくんの依頼（初稿づくり）につなぐため。
 * 出すのは依頼を読む・書き戻す 2 本と、投稿を 1 件読む道具・AI の利用ログを書く道具だけ。投稿の書き換えや予約の道具は出さない。
 */
const CONTENT_GPT_TOOLS = new Set<string>(["content_os__list_requests", "content_os__put_result", "content_os__get_post", "content_os__list_templates", "content_os__save_template", "ai_log__add", "mindmap__get_map",
  // v1.115.0：UTAGE の写しを読むだけ（過去のファネル・シナリオを見本にするため）。今すぐ取り直す utage_archive__run は出さない
  "utage_archive__status", "utage_archive__read", "utage_archive__search", "utage_archive__get",
  // v1.120.0：GPT で作って X で直接予約した画像ポストを、コンテンツくんへ残す（スキル「作った画像の保管」）
  "content_os__add_post", "content_os__update_post"]);
function createContentMcpServer(env: Env): McpServer {
  const server = new McpServer({ name: "content-mcp", version: APP_VERSION });
  const gate = { tool: (name: string, ...rest: unknown[]) => (CONTENT_GPT_TOOLS.has(name) ? (server.tool as any)(name, ...rest) : undefined) };
  registerContentRequestTools(gate as unknown as McpServer, env);
  registerContentFileTool(server, env); // v1.81.0：画像をファイルのまま受ける（_meta の openai/fileParams）
  registerContentOsTools(gate as unknown as McpServer, env);
  registerAiLogTools(gate as unknown as McpServer, env);
  registerMindmapTools(gate as unknown as McpServer, env); // v1.94.0：スライドのためにマップを読む（mindmap__get_map だけ通す）
  registerSlideTools(server, env); // v1.94.0：スライドの台帳（全部）
  registerSkillsTools(server, env); // v1.101.0：GPT もスキルの最新版を正本から読む（読むだけ）
  registerUtageArchiveTools(gate as unknown as McpServer, env); // v1.115.0：UTAGE の写しを見本として読む（読むだけ・run は通さない）
  registerManagerTools(server, env); // v1.125.0：GPT のチャットも台帳に立て、ピンし、ほかのチャットのピンを取ってくる
  return server;
}

const mcpApiHandler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (new URL(request.url).pathname.startsWith("/content/mcp")) {
      return createMcpHandler(createContentMcpServer(env), { route: "/content/mcp" })(request, env, ctx);
    }
    if (new URL(request.url).pathname.startsWith("/anken/mcp")) {
      return createMcpHandler(createAnkenMcpServer(env), { route: "/anken/mcp" })(request, env, ctx);
    }
    const server = createMcpServer(env);
    return createMcpHandler(server, { route: "/mcp" })(request, env, ctx);
  },
};

const oauthProvider = new OAuthProvider({
  apiRoute:   ["/mcp", "/anken/mcp", "/content/mcp"],
  apiHandler: mcpApiHandler,
  defaultHandler: AuthHandler,
  authorizeEndpoint:          "/authorize",
  tokenEndpoint:              "/token",
  clientRegistrationEndpoint: "/register",
  resolveExternalToken: async ({ token, env: rawEnv }) => {
    const env = rawEnv as Env;
    if (!env.MCP_SERVER_SECRET) return null;
    if (!timingSafeEqual(token, env.MCP_SERVER_SECRET)) return null;
    return {
      userId: env.MCP_DEFAULT_USER_ID,
      props:  { userId: env.MCP_DEFAULT_USER_ID },
    };
  },
});

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // v1.160.0：voice.shia2n.jp は声の住所だけ（作業場の出口に足した宛先なので、ほかの口はこの住所では開けない）
    if (isVoiceHost(url.hostname)) {
      return handleVoice(request, env);
    }

    // Browser approval is independent from MCP OAuth and its AI-controlled tool args.
    // Handle OPTIONS here as well: strict origin rather than the gateway-wide CORS '*'.
    // v1.94.0：スライドの画像（読むだけ・推測できない名前）
    if (url.pathname.startsWith(SLIDE_IMG_PATH)) {
      return handleSlideImage(request, env);
    }
    if (url.pathname.startsWith("/haaku/approvals/")) {
      return handleHaakuHumanApproval(request, env);
    }
    // v1.126.0：manager.shia2n.jp の入口は /manager と同じ画面
    if (url.hostname === "manager.shia2n.jp" && url.pathname === "/") {
      return handleManager(new Request(new URL(MANAGER_PATH + url.search, url.origin), request), env);
    }
    // v1.125.0：マネージャーくんの画面と読み口（Firebase のログインで Naoki 本人だけ・同じ住所からだけ）
    if (url.pathname === MANAGER_PATH || url.pathname.startsWith(MANAGER_PATH + "/")) {
      return handleManager(request, env);
    }
    // v1.17.0：TaskMaster の画面からマイルストーンに結ぶ受け口（Firebase のログインで守る・TaskMaster の住所だけ）
    if (url.pathname === TASK_LINKS_PATH) {
      return handleHaakuTaskLinks(request, env);
    }
    // v1.154.0：思考整理くんの右の「スライド」の欄から、トーンと構図の棚・素材の候補を読む・棚に足す（Firebase のログインで守る・思考整理くんの住所だけ）
    // v1.155.0：マーケくんの実績・メディアの画像（読むだけ・署名つきの住所）
    if (url.pathname.startsWith(MARKE_ASSET_PATH)) {
      return handleMarkeAsset(request, env);
    }
    if (url.pathname === SLIDES_PICK_PATH) {
      return handleSlidesPick(request, env);
    }
    // v1.50.0：X攻略くんの画面から TaskMaster へタスクを送る受け口（Firebase のログインで守る・X攻略くんの住所だけ）
    if (url.pathname === XKORYAKU_TASKS_PATH) {
      return handleXkoryakuTasks(request, env);
    }
    // v1.53.0：note攻略くんのレポートに haAku のメンシプ在籍数を出す受け口（読むだけ・Firebase のログインで守る・note攻略くんの住所だけ）
    if (url.pathname === NOTEKORYAKU_MEMBERS_PATH) {
      return handleNotekoryakuMembers(request, env);
    }
    // v1.35.0：案件くんの画面から案件シートを読む・足す受け口（Firebase のログインで守る・案件くんの住所だけ）
    if (url.pathname === ANKEN_SHEET_PATH) {
      return handleAnkenSheet(request, env);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
        },
      });
    }

    if (url.pathname === "/diag" && request.method === "GET") {
      return handleDiag(request, env);
    }

    // v0.47.0：置き場が生きているかを 1 画面で見る口（認証不要・秘密の値は返さない）
    // タスク：https://www.notion.so/3b99c6c1c43981ea86cde8be9a14c1bf
    if (url.pathname === "/place-check" && request.method === "GET") {
      return handlePlaceCheck(request, env);
    }

    if (url.pathname.startsWith("/taskmaster/")) {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (url.pathname === "/taskmaster/diag" && request.method === "GET") {
        return handleTaskmasterDiag(request, env);
      }
      if (url.pathname === "/taskmaster/tasks" && request.method === "GET") {
        return handleTaskmasterTasks(request, env);
      }
      if (url.pathname === "/taskmaster/tasks" && request.method === "POST") {
        return handleTaskmasterAddTask(request, env);
      }
      if (url.pathname === "/taskmaster/tasks/update" && request.method === "POST") {
        return handleTaskmasterUpdateTask(request, env);
      }
      if (url.pathname === "/taskmaster/projects" && request.method === "POST") {
        return handleTaskmasterCreateProject(request, env);
      }
      if (url.pathname === "/taskmaster/projects/delete" && request.method === "POST") {
        return handleTaskmasterDeleteProject(request, env);
      }
      return Response.json({ error: "Not Found" }, { status: 404 });
    }

    // v0.69.0：会員の門番（新しい会員の仕組みの 1 口）
    // 設計の正本：https://www.notion.so/3d19c6c1c43981579dc0ded0a37f53ab の【新】の節
    // ・/gate/resolve は本人の券そのものが認証。住所や本文の番号・メールは一切見ない
    // ・/gate/attempts は運用の数字なので合言葉が要る
    // ・/gate/diag は立っているかだけを返す（秘密の値は返さない）
    // v0.78.0：学ぶくんへセミナーを入れる口（受け付けの処理から呼ぶ・合言葉が要る）
    // 中身は道具 mn__put_seminar と同じ関数を呼んでいる。学ぶくんの表へ書く道は 1 本のまま。
    if (url.pathname === "/manabu/put-seminar" && request.method === "POST") {
      // v0.79.0：この口だけの合言葉で通す。MCP 全体の合言葉（MCP_SERVER_SECRET）では通らない
      const secret = env.MANABU_PUT_SEMINAR_SECRET ?? "";
      const authHeader = request.headers.get("Authorization") ?? "";
      if (!secret || !authHeader.startsWith("Bearer ") || !timingSafeEqual(authHeader.slice(7), secret)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      let args: PutSeminarArgs;
      try {
        args = (await request.json()) as PutSeminarArgs;
      } catch (e) {
        return Response.json({ error: "本文が読めません", detail: String(e) }, { status: 400 });
      }
      if (!args || !Array.isArray(args.rows) || args.rows.length === 0) {
        return Response.json({ error: "rows が空です" }, { status: 400 });
      }
      try {
        return Response.json({ ok: true, result: await putSeminar(env, args) });
      } catch (e) {
        return Response.json(
          { ok: false, error: "入れられませんでした", detail: e instanceof Error ? e.message : String(e) },
          { status: 500 },
        );
      }
    }

    // v1.16.0：LINE タスク秘書の受け口（認証は LINE の署名）
    if (url.pathname === "/line/webhook" && request.method === "POST") {
      return handleLineWebhook(request, env, ctx);
    }

    if (url.pathname === "/gate/resolve" && request.method === "POST") {
      return handleGateResolve(request, env);
    }
    if (url.pathname === "/gate/attempts" && request.method === "GET") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return handleGateAttempts(request, env);
    }
    if (url.pathname === "/gate/diag" && request.method === "GET") {
      return handleGateDiag(env);
    }

    // v0.27.0：UTAGE 診断エンドポイント（認証不要・秘密情報は返さない）
    if (url.pathname === "/utage/diag" && request.method === "GET") {
      return handleUtageDiag(env);
    }

    // v0.26.0：UTAGE 手動バックフィル用エンドポイント
    if (url.pathname === "/utage/backfill" && request.method === "POST") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return handleUtageBackfill(request, env);
    }

    // 2026-09-13：UTAGE の個別相談予約者をコンサルマネージャーへ手動で取り込む口
    if (url.pathname === "/consult-manager/intake" && request.method === "POST") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return handleConsultManagerIntakeHttp(env);
    }

    return oauthProvider.fetch(request, env, ctx);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // v0.31.0：cron は 2 本（"0,30 * * * *" と "15,45 * * * *"）
    // controller.cron で分岐する（Free プラン 5 本上限内・現状 2 本使用）。
    // v0.30.0 で追加した週次レビュー Slack 投稿は v0.31.0 で廃止済み（方針変更 Decision による）。
    // 週次レビューは 2026-08-11 に廃止。起動時の合図も 2026-08-15 に削除済み。
    const scheduledDate = new Date(controller.scheduledTime);
    const utcHour = scheduledDate.getUTCHours();
    const utcMinute = scheduledDate.getUTCMinutes();

    // 発火直後ログ（Cron Events / Observability に必ず記録される）
    console.log(
      "[scheduled] fired",
      JSON.stringify({
        cron: controller.cron,
        scheduled_time: scheduledDate.toISOString(),
        utc_hour: utcHour,
        utc_minute: utcMinute,
      })
    );

    const tasks: Promise<void>[] = [];

    if (controller.cron === "0,30 * * * *") {
      // v1.73.0：コンテンツくんの予約の見回り（X の住所を残し、予約の依頼を Buffer に入れる）
      tasks.push(
        runAndRecord(env, "content_schedules", async () => {
          const r = await callContentOsInternalApi<{ done?: number; waiting?: number; error?: number; x_urls?: { count?: number; error?: string } }>(env, "run-schedules", {});
          return { count: r.done || 0, detail: `予約 ${r.done || 0}・引用元待ち ${r.waiting || 0}・止まり ${r.error || 0}・住所 ${r.x_urls?.count || 0}${r.x_urls?.error ? `（住所：${r.x_urls.error}）` : ""}` };
        })
      );
      // v1.90.0：セミナーの回から TaskMaster へ（毎時 0 分）
      if (utcMinute === 0) {
        tasks.push(
          runAndRecord(env, "seminar_tasks", async () => {
            const r = await runSeminarTasks(env);
            return { count: r.added + r.moved, detail: describeSeminarTasks(r) };
          })
        );
      }
      // v1.91.0：セミナーの段取りの週 1 メール（日曜 20:00 JST＝UTC 日曜 11:00）。段取りのタスクを入れた後に読むため、上の処理を待ってから
      if (utcMinute === 0 && utcHour === 11 && scheduledDate.getUTCDay() === 0) {
        const before = tasks.slice();
        tasks.push((async () => {
          await Promise.allSettled(before);
          await runAndRecord(env, "seminar_mail", async () => {
            const r = await runSeminarMail(env);
            return { count: r.rows, detail: r.detail };
          });
        })());
      }
      // v1.92.0：TaskMaster のリマインド。v1.93.0 から 30 分ごと（着手は選んだ時刻・期限切れは 7:00 JST）
      {
        tasks.push(
          runAndRecord(env, "task_remind", async () => {
            const r = await runTaskRemind(env);
            return { count: r.count, detail: r.detail };
          })
        );
      }
      // 既存：UTAGE ポーリング（毎回 30 分ごと）
      tasks.push(
        runAndRecord(env, "utage_polling", async () => {
          const summary = await handleUtagePolling(env);
          return {
            count: summary.readers_total,
            detail: `対象アカウント ${summary.accounts} 件・読者 ${summary.readers_total} 件を送信`,
          };
        })
      );

      // 既存：ネタ9本メール（UTC 18:00 / 22:00 のみ発火）
      // 2026-08-04：NETA_MAIL_ENABLED が "1" のときだけ実行する。
      // それ以外（未設定を含む）は失敗扱いにせず、通常のログを残して飛ばす。
      // throw しないのは、止めている状態を Cron Events の失敗として
      // 記録し続けると、本当の失敗が埋もれるため。
      if (utcMinute === 0 && (utcHour === 18 || utcHour === 22)) {
        if (env.NETA_MAIL_ENABLED === "1") {
          tasks.push(
            runAndRecord(env, "neta_mail", async () => {
              await handleScheduled(env);
              return { count: 9, detail: "ネタ9本のメールを送信" };
            })
          );
        } else {
          // 止めていることも記録に残す。記録が無いと「壊れて動いていない」と
          // 見分けが付かなくなるため。
          tasks.push(
            recordSkipped(
              env,
              "neta_mail",
              "入切スイッチが入っていないため送っていません（意図的な停止）"
            )
          );
          console.log(
            "[scheduled] neta-mail skipped",
            JSON.stringify({
              reason: "NETA_MAIL_ENABLED is not \"1\"",
              utc_hour: utcHour,
            })
          );
        }
      }

      // 2026-08-09：Buffer の反応の数字を ContentOS の成績へ戻す
      // （UTC 03:00 = JST 12:00 のみ発火）
      // Buffer 側の数字は 1 日 1 回まとめて更新される（2026-08-09 の実測では
      // JST 10:52）。その後に取りに行く時刻として正午を選んだ。
      // Zeus 同期（JST 03:00）・データの控え（JST 04:00〜06:45）とは重ならない。
      if (utcMinute === 0 && utcHour === 3) {
        tasks.push(
          runAndRecord(env, "contentos_metrics", async () => {
            return await handleContentOsMetricsSync(env);
          })
        );
      }

      // 2026-08-16：数字の 1 画面（把握くん）の上位の目標 2 欄を入れる
      // （UTC 18:30 = JST 03:30 のみ発火）
      // 依頼書：https://www.notion.so/3be9c6c1c439818992dccf7adb533c5a
      // 入れるのは着金としあらぼの在籍の 2 つだけ。インプは人が入れる側に残す
      // （ContentOS が日ごとの増分を持っていないため・2026-08-16 Naoki 判断）。
      // Zeus の取り込み（JST 03:00）とデータの控え（JST 04:00 開始）の間に置いた。
      // cron 枠は増やさず、既存の 0,30 の枠に相乗りする。
      if (utcMinute === 30 && utcHour === 18) {
        tasks.push(
          runAndRecord(env, "haaku_fill", async () => {
            return await handleHaakuFill(env);
          })
        );
      }

      // 2026-10-12：haAku のホームの率を毎週残す（日曜の UTC 14:30 = JST 23:30 のみ発火）
      // 依頼書：https://www.notion.so/3f69c6c1c43981b8bb09fa162e38da9b（要件 4・あとで分析に使う）
      // 既存の 0,30 の枠に相乗りする。日曜の 23:30 は控え・Zeus・夜の書き込みのどれとも重ならない。
      if (utcMinute === 30 && utcHour === 14 && scheduledDate.getUTCDay() === 0) {
        tasks.push(
          runAndRecord(env, "haaku_weekly", async () => {
            if (!env.NAOKI_UID) throw new Error("NAOKI_UID がありません");
            return await snapshotWeekly({ token: await getFirestoreToken(env), uid: env.NAOKI_UID });
          })
        );
      }

      // 2026-10-13（v1.15.0）：その日の記録を、毎日 JST 0 時台に前の日の分だけ組む（UTC 15:00）
      // 依頼書：https://www.notion.so/3f89c6c1c43981308c9dc4e780af3f0d
      // 15:30 は、15:00 の回が今日うまく終わっていないときだけもう一度組む（毎日 1 回を守るため）
      if (utcHour === 15 && (utcMinute === 0 || utcMinute === 30)) {
        tasks.push((async () => {
          if (utcMinute === 30) {
            const last = (await readAllRuns(env)).haaku_day_record?.[0];
            const since = new Date(Date.UTC(scheduledDate.getUTCFullYear(), scheduledDate.getUTCMonth(), scheduledDate.getUTCDate(), 15, 0)).toISOString();
            if (last && last.status === "success" && last.at >= since) return;
          }
          await runAndRecord(env, "haaku_day_record", async () => {
            const r = await buildDayRecord(env, yesterdayJst(scheduledDate));
            return { count: r.counts.done, detail: r.detail };
          });
        })());
      }

      // 2026-11-03（v1.66.0）：note のフォロワー数とメンシプ人数を毎朝 1 回残す（UTC 22:30 = JST 07:30・控えの 04:00〜06:45 のあと）
      if (utcMinute === 30 && utcHour === 22) {
        tasks.push(runAndRecord(env, "note_counts", async () => await recordNoteSnap(env)));
      }

      // 2026-10-14（v1.16.0）：LINE タスク秘書の後片付け（UTC 16:00 = JST 1:00 のみ・鍵が入っているときだけ）
      // 候補 7 日・受け取りの印 2 日・期限切れの結ぶ番号を消す。他人の発言を長く持たないため
      if (utcMinute === 0 && utcHour === 16 && env.LINE_CHANNEL_SECRET && env.LINE_CHANNEL_ACCESS_TOKEN) {
        tasks.push(runAndRecord(env, "line_inbox_cleanup", async () => await cleanupLineInbox(env)));
      }

      // 2026-10-13（v1.13.0）：haAku のマスの期限を、結んだ TaskMaster のタスクの期限へ写す（30 分ごと・毎回）。v1.14.0 から着手日も同じ回で写す
      // 依頼書：https://www.notion.so/3f79c6c1c43981448625fbcf4ebde941
      // ガントのドラッグで変わったマスの期限を拾うため。読むのは結んだタスクだけ（id で読む）・値が変わらなければ書かない
      tasks.push(
        runAndRecord(env, "haaku_deadline", async () => {
          if (!env.NAOKI_UID) throw new Error("NAOKI_UID がありません");
          return await syncTaskDeadlines({ token: await getFirestoreToken(env), uid: env.NAOKI_UID });
        })
      );

      // 2026-09-13：UTAGE の個別相談予約者をコンサルマネージャーへ取り込む
      // （UTC 23:00 = JST 08:00 のみ発火）。既存の 30 分ごとの枠に相乗りする。
      if (utcMinute === 0 && utcHour === 23) {
        tasks.push(
          runAndRecord(env, "consult_intake", async () => {
            return await handleConsultManagerIntake(env);
          })
        );
      }

      // 2026-08-28：面談の予定を読んで、しあらぼ管理の最終面談日へ入れる
      // （UTC 22:30 = JST 07:30 のみ発火）
      // 依頼書：https://www.notion.so/3ca9c6c1c43981fd9575e6e9fdb4059b
      // 時刻の理由：データの控え（JST 04:00〜06:45）が終わったあとで、朝の報告より前。
      // ネタ9本メール（UTC 22:00）とも分（30 分）が違うので同じ発火に乗らない。
      // cron 枠は増やさず、既存の 0,30 の枠に相乗りする。
      if (utcMinute === 30 && utcHour === 22) {
        tasks.push(
          runAndRecord(env, "shiarabo_mtg", async () => {
            return await handleShiaraboMtgSync(env);
          })
        );
      }

      // 2026-08-05：データの控え（UTC 19:00 = JST 04:00 に開始）
      // Zeus 同期（JST 03:00）の 1 時間後に置く。同じ時刻に重ねると、
      // どちらの不調で遅れているのか分からなくなるため。
      // cron 枠は増やさず、既存の 0,30 の枠に相乗りする。
      //
      // 2026-08-06（v0.40.0）：1 回で全部やると外部呼び出しの上限に当たるため、
      // JST 04:00 〜 06:45 の 15 分おきの発火で続きから処理する。
      // 記録が残るのは、そろった回か、最後の回（JST 06:45）だけ。
      if (isBackupSlot(utcHour, utcMinute)) {
        tasks.push(
          runBackupSlot(
            env,
            isBackupStart(utcHour, utcMinute),
            isBackupLastChance(utcHour, utcMinute)
          ).then(() => undefined)
        );
      }
    } else if (controller.cron === "15,45 * * * *") {
      // v1.127.0：マネージャーくんのつなぎ（判断待ち ⇄ TaskMaster・NotebookLM へのドキュメント）
      tasks.push(
        runAndRecord(env, "manager_links", async () => {
          const t = await syncAllDecisionTasks(env);
          const n = await exportNotebook(env);
          const q = await runAllWaiting(env); // v1.131.0：順番待ちの依頼（回数の上限で戻ったものなど）をもう一度動かす
          const kz = await runKaizen(env).catch((e) => ({ ran: false, reason: String((e as Error)?.message || e).slice(0, 120) })); // v1.142.0：週 1 回の改善係
          const tmSync = await syncFromTaskmaster(env).catch((e) => ({ error: String((e as Error)?.message || e).slice(0, 120) })); // v1.138.0：TaskMaster の期日・重要度・完了を作業へ
          const slept = await sleepStaleChats(env).catch(() => -1); // v1.151.0：3 日触っていないチャットを寝かせ中へ
          const closedN = await closeLongAsleep(env).catch(() => -1); // v1.157.0：14 日寝かせ中のチャットを閉じる（触ると戻る）
          const idle = await completeIdleWorks(env, ["受け箱", KAIZEN_WORK]).catch(() => -1); // v1.157.0：中のチャットが全部閉じた作業を完了に
          return { count: t.added + t.done + (n.wrote ? 1 : 0) + q.fired, detail: `寝かせ中へ ${slept}／自動で閉じた ${closedN}／自動で完了 ${idle}／判断のタスク 立てた ${t.added}・済み ${t.done}・失敗 ${t.errors}／NotebookLM：${n.message}／依頼 動かした ${q.fired}・失敗 ${q.errors}／改善係 ${kz.ran ? "出した" : kz.reason}／TaskMaster ${"error" in tmSync ? "読めない：" + tmSync.error : `写した ${tmSync.updated}・完了 ${tmSync.done}`}` };
        })
      );
      // 2026-10-07（v1.1.0）：会員管理くんの自動写像（handleAutoMappingCron）を止めた。
      // プラン表から権利を付ける仕組みは 2026-09-07 に手放す側と決まり、支払いからの権利は
      // shr-webhook が新しい表 member_entitlement へ付けている。この枠は控えの続きだけになる。

      // 2026-08-06（v0.40.0）：控えの続き。15 分おきに進めたいので、
      // こちらの枠でも同じ判定で呼ぶ。開始は 0,30 側の JST 04:00 のみ。
      if (isBackupSlot(utcHour, utcMinute)) {
        tasks.push(
          runBackupSlot(
            env,
            isBackupStart(utcHour, utcMinute),
            isBackupLastChance(utcHour, utcMinute)
          ).then(() => undefined)
        );
      }
    } else {
      // 想定外の cron が来た場合はログのみ（fail しない）
      console.warn(
        "[scheduled] unknown cron",
        JSON.stringify({ cron: controller.cron })
      );
    }

    // v1.68.0（2026-11-06）：UTAGE の写し。毎晩 JST 3 時台に始め、15 分ごとに少しずつ進める（どちらの cron でも呼ぶ）。
    // 動いた回（読んだ・読み終えた・止まった）だけ記録する（何もしない 15 分ごとの記録で、ほかの記録が押し出されないため）
    tasks.push(
      (async () => {
        const t0 = Date.now();
        try {
          const r = await utageArchiveTick(env);
          if (r.did || r.finished || r.stopped) {
            await appendRun(env, "utage_archive", { at: new Date().toISOString(), status: "success", count: r.did, detail: `回 ${r.run}・読んだ ${r.did}・残り ${r.left}${r.finished ? "・読み終えた" : ""}${r.stopped ? "・" + r.stopped : ""}`, duration_ms: Date.now() - t0 });
          }
        } catch (e) {
          await appendRun(env, "utage_archive", { at: new Date().toISOString(), status: "failure", count: null, detail: e instanceof Error ? e.message : String(e), duration_ms: Date.now() - t0 });
          throw e;
        }
      })()
    );

    // v1.78.0（2026-11-10）：note攻略くんの見る相手の月の数字とスワイプ候補。15 分と 45 分の cron で 1 人ずつ進める（動いた回だけ記録）
    tasks.push(
      (async () => {
        const t0 = Date.now();
        if (controller.cron !== "15,45 * * * *") return; // 30 分ごと（15 分と 45 分）に 1 人。外への呼び出しの数を、同じ回のほかの処理と合わせて上限に収めるため
        try {
          const r = await othersTick(env, controller.scheduledTime);
          if (r.did) await appendRun(env, "notekoryaku_others", { at: new Date().toISOString(), status: "success", count: 1, detail: `${r.detail}・残り ${r.left} 人`, duration_ms: Date.now() - t0 });
        } catch (e) {
          await appendRun(env, "notekoryaku_others", { at: new Date().toISOString(), status: "failure", count: null, detail: e instanceof Error ? e.message : String(e), duration_ms: Date.now() - t0 });
          throw e;
        }
      })()
    );

    // エラーを握りつぶさず再 throw して Cron Events に失敗記録
    const results = await Promise.allSettled(tasks);
    const failed = results.filter((result) => result.status === "rejected");

    if (failed.length > 0) {
      console.error(
        "[scheduled] failed",
        JSON.stringify({
          cron: controller.cron,
          failed_count: failed.length,
          results: results.map((result) =>
            result.status === "rejected"
              ? {
                  status: "rejected",
                  reason:
                    result.reason instanceof Error
                      ? result.reason.message
                      : String(result.reason),
                }
              : { status: "fulfilled" }
          ),
        })
      );
      throw new Error(`scheduled tasks failed: ${failed.length}/${results.length}`);
    }

    console.log(
      "[scheduled] completed",
      JSON.stringify({
        cron: controller.cron,
        task_count: tasks.length,
      })
    );
  },
};
