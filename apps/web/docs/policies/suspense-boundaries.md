---
title: Suspense Boundary Policy
doc_type: policy
status: accepted
area: web
applies_to:
  - apps/web/src
topics:
  - suspense
  - react-query
  - error-boundary
when_to_read:
  - WebアプリでSuspense、ErrorBoundary、React Queryのqueryを使う表示を追加または変更するとき
  - Suspense fallback、error fallback、条件変更後の復帰を扱うとき
---

# Suspense Boundary Policy

Suspense を使う API 読み込みは、近い実装の形に合わせて、表示状態と復帰条件を明確にします。
取得失敗の表示範囲、説明、再試行操作は [Error Presentation Policy](error-presentation.md) に従います。

## 基本方針

- Suspense を使う API 読み込みを追加または変更する場合は、原則として `useSuspenseQuery` と `Suspense` の形に揃えます。
- query hook は resolved data を返し、`useSuspenseQuery` を呼ぶ resolved component を対応する `Suspense` と `ErrorBoundary` の内側に置きます。
- `useQuery`、local loading state、手動 fetch へ切り替える場合は、変更前に理由を明確にします。
- query result の `promise` と `React.use(promise)` をデータ取得の読み取り経路にしません。

## 境界変更時の確認

境界を追加・変更するときは、境界ごとに loading、error、正常表示の責務と、次の復帰経路を確認します。

- **条件変更**　月、検索条件、ID などの変更で再表示する場合、query key の変更だけに頼らず、境界を所有する component が同じ入力から `resetKeys` を組み立てます。入力の正規化と共有は[キャッシュ方針](query-cache.md#基本方針)に従います。変更後の復帰は[テスト方針](test-policy.md#基本方針)に従って確認します。
- **同じ入力での再試行**　取得失敗から復帰させる表示には再試行の操作を設け、再取得と ErrorBoundary の reset を連動させます。実際の操作と API 境界を通して、取得失敗から正常表示へ戻ることを回帰テストで確認します。

## 複数 query の開始順序

- 相互にデータ依存しない query は、先に suspend する query の resolved component 配下へ移して不要な waterfall を作らず、並行して開始します。
- 後続 query の入力が先行 query の結果に依存する場合だけ直列化し、その依存関係を呼び出し構造から確認できる形にします。
- 同じ loading、error、復帰責務を持つ複数 query は、共通の resolved component で `useSuspenseQueries` を使って開始します。
- loading、error、復帰責務が異なる複数 query は、境界を統合せず、prefetch などによって独立した境界を維持したまま並行して開始します。

## 関連ポリシー

- `apps/web/docs/policies/query-cache.md`
- `apps/web/docs/policies/test-policy.md`
