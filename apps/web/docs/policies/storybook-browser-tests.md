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

Storybook のブラウザテストは opt-in で運用します。

コンポーネントに Story を作成する条件は `apps/web/docs/policies/component-structure.md` で定義します。そこで作成対象になった component Story も、以下の条件に該当しない限り browser test の対象にはしません。

`pnpm --filter web test:storybook --reporter=dot --silent` は [テスト用の収集設定](../../.storybook-test/main.ts) に列挙したファイルから、`browser-test` tag が付いた story だけを実行します。Page story に加えて、Sidebar や支払いフォームなど、ブラウザでの確認が必要なコンポーネントのファイルを個別に指定します。

Web の通常検証では Storybook browser test を常時実行しません。`browser-test` 対象の story、`apps/web/.storybook-test/`、または Storybook browser-test 設定に影響する変更がある場合に実行します。

共有 provider や既定値の変更が `browser-test` 対象の story の表示・操作・期待値に影響する場合も、影響を受ける既存 story の期待値を同期し、browser suite を実行します。story や設定ファイルに直接差分がないことだけを理由に実行を省略しません。

共有設定の `apps/web/.storybook/preview.tsx` と `apps/web/.storybook/vitest.setup.ts` は
`.storybook-test`から読み込まれるため、追加・変更・削除時にbrowser suiteを実行する。
Storybook projectを定義する `apps/web/vitest.config.ts` も対象とする。
これらのファイルに `browser-test` という文字列があるかどうかで実行を省略しない。
カタログ専用の `.storybook/main.ts` などは、それだけで実行対象を広げない。

検証を置く単位は [Web Test Policy](test-policy.md#ページとコンポーネントのどちらで確認するか) に従います。ブラウザ実行は、実寸でのレイアウトやフォーカス移動など、実ブラウザで確認する理由がある story に絞ります。

## 対象にする story

- Page コンポーネントの story
- Router、QueryClient、MSW、Theme など複数 provider をまたぐ story
- Dialog、Popover、Portal、focus trap などブラウザ寄りの挙動を含むページ級 story
- ブラウザ上での表示または操作確認に明確な価値がある story

## 対象にしない story

- Button、Field、Input、Card などの leaf component のカタログ用途 story
- 同名の `.test.tsx` で挙動を十分確認している component story
- props の見た目違いを並べるだけの story

## 見た目を画像で確認する場面

継続して守りたい配置や文字の収まりは、その状態を再現する最小の Story で画像比較します。たとえば「よくある支払い」は、320px 幅で長いメモを持つ候補が2列に収まる状態を、候補一覧だけ撮影します。候補を選ぶと入力値が変わることや、編集を取り消すと元の値に戻ることは操作テストで検証し、座標や寸法の比較を混ぜません。今回だけ余白や色を見比べれば足りる変更は、Story を開いて目視確認します。

- 対象の `browser-test` Story で画面幅とデータを固定し、`play` で表示が揃うのを待ちます。`import.meta.vitest` が使えるブラウザテストで、守りたい要素に `toMatchScreenshot()` を実行します。通常の Storybook では同じ状態を目視できます。
- 通常の比較はリポジトリルートで `pnpm run web:test:storybook` を実行します。基準画像は Story 隣の `__screenshots__/` にブラウザ・OS ごとに保存します。Linux の基準には [Frontend CI の storybook-test](../../../../.github/workflows/frontend_ci.yaml) と同じコンテナを使います。
- 差が出たら、テストの出力から基準画像と今回の画像を開いて見比べます。同じ寸法なら画素の差分画像も生成されます。CI では対象の Actions run の `storybook-visual-differences` artifact から取得できます。意図した変更は対象の Story と環境に絞り、たとえば `pnpm --filter web test:storybook FrequentPaymentSuggestions -t "Narrow Candidates" -u` で基準を更新します。変更した PNG は PR でレビューします。

## 追加ルール

Storybook test project の収集範囲は、Story の責務を Page へ移す理由にしません。子コンポーネントが所有する状態は、そのコンポーネント自身の Story に定義し、browser test で実行するためだけに Page Story へ重複して定義してはいけません。現行の収集範囲に含まれない component Story はカタログ用途として扱い、browser test の対象にする必要がある場合は、収集範囲の変更を別途判断します。

新しい Page story を追加するときは、meta の `tags` に `browser-test` を付けます。

```ts
const meta = {
  title: "Pages/ExamplePage",
  component: ExamplePage,
  tags: ["browser-test"],
} satisfies Meta<typeof ExamplePage>
```

Page 以外の story に `browser-test` を付ける場合は、ブラウザテスト対象にする理由が story の責務から読み取れるようにしてください。

通常の Storybook は `apps/web/.storybook/` を使い、カタログ用途として全 story を読み込みます。
