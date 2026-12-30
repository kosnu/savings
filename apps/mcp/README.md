# Burneto MCP

[利用ストーリー](../../docs/user-stories/mcp.md)を実現するためのMCPサーバー。Webの静的配信と分離したCloudflare Workerで、Streamable HTTPの `/mcp` を提供する。

## 現在の範囲

接続・機能一覧取得・再接続のみ。MCPの2025-era初期化と2026-era discoveryに対応するstatelessなSDKを使う。機能一覧は空で、Supabaseへの接続・認証情報・家計簿の参照や変更は存在しない。利用者の認可は後続のIssueで扱う。

## ローカル検証

リポジトリルートで実行する。

```sh
pnpm ci
pnpm --filter mcp typecheck
pnpm --filter mcp test
pnpm --filter mcp dev --port 8787
```

別のターミナルから `pnpm --filter mcp check:connection http://127.0.0.1:8787/mcp` を実行すると、実際のMCPクライアントで初期化・機能一覧・再接続を確認できる。

## Dev配信

`Deploy Dev MCP` workflowをmainから手動実行する。対象は `burneto-mcp-dev` のみ。配信後の接続検査まで成功すれば、Dev環境で接続基盤を確認できたことになる。本番配信とDB変更は行わない。
