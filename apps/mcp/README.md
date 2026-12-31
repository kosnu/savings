# Burneto MCP

[利用ストーリー](../../docs/user-stories/mcp.md)を実現するMCPサーバー。Webの静的配信と分離したCloudflare Workerで、Streamable HTTPの `/mcp` を提供する。

## 認可

MCPクライアントにはOAuth 2.1で専用トークンを発行する。本人はBurnetoの既存Supabase Authでログインし、連携先と許可する操作を確認する。`household:read` は利用可能な帳簿・カテゴリ・支払い・予算の参照、`payments:create` は個別承認した支払いの登録を表す。`list_books` と `list_categories` で本人が利用できる帳簿とカテゴリを取得できる。`prepare_payment` で内容を用意し、利用者がチャットで承認した内容のみ `create_payment` に渡す。同じ操作IDの再試行は重複しない。`payments:update` は個別承認した支払いの変更を許可する（既存連携には自動付与されず、再連携による許可が必要）。`prepare_payment_update` で対象IDと変更項目を固定し前後の内容を取得する。本人が承認した変更だけを `update_payment` へ渡す。未指定項目は保持され、対象が別途変更された場合は再準備する。`get_monthly_summary` は指定帳簿・月の有効予算・支出合計・残額を取得する。`get_category_summary` は指定帳簿・月のカテゴリ別予算・支出（未分類を含む）を取得する。`search_payments` は指定帳簿・期間の支払いをカテゴリやメモで絞り込み、30件ずつ取得する。

Supabaseの通常トークンを外部クライアントに渡さず、Worker内の認可grantに暗号化して保持する。MCPトークンの検証に加え、既存の本人・利用停止判定とSupabaseの連携許可の正本を確認する。設定の「連携中のアプリ」で解除すると、KVにトークンが残っていても以後のアクセスとトークン更新を拒否する。家計簿機能は許可scopeを確認し、本人トークンを用いて既存のDB認可を適用する。既存の連携に削除権限を追加しない。支払いを削除するには新たに `payments:delete` を許可する。

`prepare_payment_deletion` で帳簿IDと支払いIDを指定し、取得した1件を利用者が明示的に削除する場合のみ同じ操作ID・対象を `delete_payment` に渡す。準備後に対象が変わった場合は削除しない。同じ操作IDを再試行しても別の支払いは削除されない。一括操作は対象外。

## ローカル開発

`pnpm ci` 後、既存の[ローカルSupabase](../api/README.md#ローカル-supabase-の起動)を起動する。ローカルAuthのredirect許可 (`AUTH_REDIRECT_URL`) は、WebとMCPのcallbackを含むループバックの範囲にする（例: `http://127.0.0.1:*/**`）。Hosted環境にはこの緩い許可を適用しない。

```sh
MCP_SUPABASE_URL=http://127.0.0.1:54321 \
MCP_SUPABASE_PUBLISHABLE_KEY=<local-publishable-key> \
pnpm --filter mcp dev --port 8787
```

クライアントの接続先は `http://127.0.0.1:8787/mcp`。Webの接続案内は `VITE_MCP_URL` を参照する。ポートなどを変えた場合はWeb起動時にも同じURLを渡す。通常のWebログインは変更しない。KVのローカル実装もWorkerと同時に起動する。

`pnpm --filter mcp test` は実際のWorkerランタイム・KV・MCPクライアントを使い、SupabaseとのHTTP境界のみ合成応答を使う。`pnpm --filter mcp check:connection <接続先>` はOAuth discoveryと未認証拒否を確認する。テスト用MCP access tokenを環境変数 `MCP_ACCESS_TOKEN` に渡すと、初期化・機能一覧取得・再接続も確認できる。

## Dev Preview配信

Webと同様に `preview` ラベルまたは `Deploy Dev MCP Preview` の手動実行で、PRごとのnative Preview `pr-<番号>-burneto-mcp-dev.coursek8814.workers.dev/mcp` を配信する。PR終了後は対象Previewだけを削除する。固定Dev Workerへの通常配信は行わない。

Dev DB変更がある場合はmigrationを先に適用する。Dev SupabaseとOAuth KVを共用する。GitHubのdevelopment EnvironmentのVariable `MCP_OAUTH_KV_ID` に既存Dev KVのIDを設定し、Dev AuthのRedirect URLsに `https://pr-*-burneto-mcp-dev.coursek8814.workers.dev/callback?state=*` を許可する。各Previewは自分のoriginだけを許可し、OAuthの対象URLも分離される。実アカウントでの認可・接続確認は別途行う。本番配信・本番DB変更は対象外。

## 本番配信の準備と確認

配信先は専用Worker `burneto-mcp` の `https://mcp.burneto.com/mcp`。Webと同じRelease SHAをDB → Web → MCPの順に配信する。MCP対応前のReleaseではMCPを配信しない。

初回の正式公開前に管理者が次を設定する（利用者ごとの設定は不要）。

- Cloudflareに **本番専用** OAuth KV namespaceを作成し、GitHub production EnvironmentのVariable `MCP_OAUTH_KV_ID` にIDを設定する。developmentのIDと一致しないことを確認する。既存のDev KVは変更しない。
- Burneto本番Supabase AuthのRedirect URLsに `https://mcp.burneto.com/callback?state=*` を追加する。既存のWeb callbackを保持し、他のoriginを許可しない。
- productionの既存Cloudflare配信権限で専用Workerとcustom domainを配信できることを確認する。本番Supabase URL・公開可能キーは既存Webと同じproduction Environmentのsecretを使用する。

公開は[既存の本番リリース手順](../../docs/production-release/index.md)に従う。公開後、対応クライアントでGoogle認証・許可/拒否・1件の支払い登録とWebへの反映・月次/カテゴリ集計・明細検索・解除後の拒否を確認する。未確認のクライアントを対応済みと案内しない。

### 過剰アクセスと監視

Hosted WorkerはCloudflareのrate limit bindingで、接続元IPごと毎分300リクエスト、認可済み利用者ごと毎分120リクエストを制限する。各Cloudflare locationでの近似値であり厳密な全世界共通上限ではない。超過時はHTTP 429（`Retry-After: 60`）、制限基盤が利用できない場合は503として停止する。Devと本番のnamespaceは分離する。

Workers Logsで固定の失敗分類 `mcp_failure` とstageを監視する。認証情報・URL・利用者ID・明細・SDKのエラー本文をアプリのログに渡さない。OAuthのquery stringをログから除去し、自動invocation logsとtracesを無効化する。障害時はWorkersのエラー率、固定分類、配信runを照合し、実アカウント情報をログに追加しない。
