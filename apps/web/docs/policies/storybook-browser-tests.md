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

## 画像差分をレビューする場合

狭い画面で長い候補名を読み取れるか、翻訳によって操作ラベルが欠けないかなど、変更後も人が比較したい表示に VRT を使います。操作や状態変化は、入力値・保存結果・フォーカス・エラーメッセージで検証します。そのテストに座標や寸法の比較を混ぜません。一度のデザイン調整は該当する Story を表示して確認し、継続した比較が必要な部分だけに基準画像を持ちます。

[テスト用の収集設定](../../.storybook-test/main.ts)の `visualStories` にファイルを含め、対象の Story に `visual-test` タグを付けます。`parameters.visualTarget(canvasElement)` で比較する要素を返します。Portal 内の要素は同じ document の body から探せます。データ・言語・画面幅を揃え、API 応答やアニメーションが落ち着いた状態を撮影します。日付などの可変表示や、判断に不要な周辺の UI は撮影範囲から外します。

1. リポジトリの依存関係をインストールし、Docker を起動して、ルートで `pnpm run web:test:visual` を実行します。Storybook と Vitest はローカルで動き、Chromium は CI と同じ Linux/amd64 の Playwright イメージで描画します。
2. 差分が出たら、Story の隣の `__screenshots__/` にある基準画像と、`apps/web/.vitest/attachments/` の実画像・差分画像を確認します。画像サイズが異なる場合は基準画像と実画像を直接比べます。PR では Frontend CI の artifact `storybook-visual-diff` から画像を取得できます。
3. 意図した変更なら `pnpm run web:test:visual --update -t "Narrow Japanese Form"` のように対象のテスト名を指定して更新します。基準 PNG の変更を PR でレビューし、更新フラグを外して比較が成功することを確認します。意図しない差分は UI を修正します。
