---
title: Storybook Browser Tests
doc_type: policy
status: accepted
area: web
applies_to:
  - apps/web
topics:
  - storybook
  - browser-test
  - vitest
when_to_read:
  - Storybookのブラウザテスト対象を変更するとき
  - component storyを追加または変更するとき
  - Page storyを追加または変更するとき
  - `pnpm --filter web test:storybook` の対象範囲を確認するとき
---

# Storybook Browser Tests

Story の作成条件は [Component Structure](component-structure.md)、ページと部品の責務は [Web Test Policy](test-policy.md#ページとコンポーネントのどちらで確認するか) に従います。通常の Storybook は全 Story をカタログに表示します。

## 画像で確認する状態

`apps/web/src/features/<feature>/index.ts` が公開する UI を `meta.component` に持つファイルには、meta に `tags: ["visual-test"]` を付けます。通常表示のほか、展開・エラー、幅や言語によって配置や文字の収まりが変わる各 Story がこのタグを継承します。公開 API とタグの対応はテストで検査します。

- 内部部品の状態は部品自身のカタログで再現します。配置を継続して保証する場合は、公開 UI の Story から実際に開く・入力するなどして、その組み合わせを撮影します。
- Page を撮影するのは、ヘッダーと本文の重なり、スクロール後の通知や複数 Feature の並びなど、Page 固有の配置に受け入れ条件がある場合です。該当する Story にだけ `visual-test` を付けます。
- 同じ表示に至る複数の入力経路は、一つの Story が画像を担当します。操作や寸法だけを確認する Story、何も描画しない Story が meta のタグを継承する場合は `!visual-test` を指定します。一度確認すれば足りる表示はカタログで目視します。

VRT は `play` の完了後にビューポートを撮影します。非同期表示では、Story が意図するデータ、エラー文言、またはローディング表示が現れるまで待ちます。日時・入力・MSW 応答を固定し、読み込み中の Story には明示的に保留する応答を使います。Portal やスクロール領域の中に対象がある場合は、対象が画面に出るところまで Story で再現します。

## 操作と寸法

- `browser-test` では入力後の値、保存結果、キャンセル後の値、フォーカスの戻り先などを確認します。Page では遷移や別の Feature への反映を確認し、部品内で完結する同じ操作を繰り返しません。
- タップ領域の最小高さや、仕様で決まった間隔は `browser-test` と `dimension-test` を付けた専用 Story で測ります。文字の見切れ、折り返し、要素同士の重なりは VRT の画像で確認します。
- `pnpm run web:test:storybook` は[ブラウザテスト用の収集設定](../../.storybook-test/main.ts)にあるファイルのうち、`browser-test` が付いた Story を実行します。新規ファイルにこれらの検証を置くときは収集設定にも追加します。Page の操作テストは meta に `browser-test` を指定し、画像専用の派生 Story では `!browser-test` を指定します。

操作・寸法の対象 Story、共有 provider、`.storybook-test/`、共有の `.storybook/preview.tsx`・`.storybook/vitest.setup.ts`、`vitest.config.ts` の変更が検証結果に影響するときはブラウザテストを実行します。

## PR での画像比較と基準画像の更新

リポジトリルートで Docker を起動した状態で実行します。ローカルと PR の CI は、依存に合わせた Playwright 公式の Linux AMD64 Chromium を使います。通常の比較は次のコマンドです。

```sh
pnpm run web:test:visual
```

基準画像は各 Story の隣の `__screenshots__/` にあります。差分があると CI の `Compare Storybook screenshots` が失敗します。該当 run の Artifacts から `storybook-visual-diff` を開き、該当 Story の `reference`（基準）・`actual`（変更後）・`diff`（差分）を同じフォルダで確認します。画像サイズが変わった場合は基準画像と変更後の画像を比較します。

見た目や操作の維持を前提に UI 基盤・共有部品を置き換えるときは、基準画像を更新する前に、PR の比較元（通常は `main`）と変更後を同じ条件で比較します。意味色や配置は、同じデータ・幅・配色で代表状態を開いて照合します。重なりやフォーカスが影響を受ける操作は、開くだけでなく、実ブラウザで対象を選択できるか、Tab がどこに止まるかなど、利用者が得る結果まで確認します。更新後の VRT 成功は比較の代わりにしません。意図した差分と未確認事項だけを既存のレビュー結果に残し、影響しない画面への検査や新しいテストを一律には追加しません。

意図した変更や新規 Story は、ファイルとテスト名を指定して画像を生成します。次の例は支払い作成フォームを日本語で開いた状態だけを更新します。

```sh
pnpm run web:test:visual CreatePaymentModal.stories -t 'Narrow Japanese Form$' --update
pnpm run web:test:visual CreatePaymentModal.stories
```

生成した PNG を PR に含め、Files changed で変更前後の表示をレビューします。マージ後はその画像が次回の基準になります。CI は基準画像を更新しません。
