---
title: GitHub Issue Template Selection Policy
doc_type: policy
status: accepted
area: repository
applies_to:
  - .github/ISSUE_TEMPLATE
  - .agents/skills
  - docs/ai-driven-development
topics:
  - github
  - issue
  - issue-template
  - feature-request
  - ai-driven-development
  - requirements
when_to_read:
  - GitHub Issueを作成するとき
  - Issueテンプレートを追加または変更するとき
  - Feature Request、Task、Bug Reportの選択に迷うとき
---

# GitHub Issue Template Selection Policy

## 基本原則

- ユーザーがテンプレートを明示した場合は、その指定を優先する。依頼内容とテンプレートの責務が矛盾する場合は、Issueを作成する前に確認する。
- 明示がない場合は、Issueの役割を以下の順に判定する。
- 過去のIssue、会話ログ、agentのメモは参考情報に限る。現在の依頼、関連Issue、リポジトリ内の正本文書とテンプレート定義を優先する。

## 選択順序

### 1. Bug Report

既存の期待動作が壊れている、または以前は動いていた挙動が退行している場合に選ぶ。

新しい期待動作を追加する依頼は、既存機能に関係していてもBug Reportとして扱わない。

### 2. Task

次のいずれかに該当する場合に選ぶ。

- 既存Issue、Requirements / PRD、Design Docなどで確定した成果を実行する下位作業
- 新しいプロダクト価値の判断を必要としない、保守、運用、依存更新、文書修正などの独立作業

UI、挙動、制約、完了条件が具体的というだけでTaskを選ばない。

### 3. Feature Request

新しい価値または既存価値の変更を定義する場合に選ぶ。

Feature RequestはAIDDのintent入力として扱う。Issueの作成と開発の実行依頼は区別する。実行を依頼した場合の通常の委任範囲は[workflow](../../../../docs/ai-driven-development/workflow.md)に従い、ローカル完了などの個別の制限があればIssueに記載する。

Feature Requestの内容と後続成果物の責務は、[AI Driven Development Issue Guidelines](../../../../docs/ai-driven-development/issue-guidelines.md)に従う。

## 曖昧な場合

リポジトリ内の関連Issueと正本文書を確認してもTaskとFeature Requestのどちらか決められない場合は、次の一点だけを確認する。

> このIssueは確定済みの上位Issueや仕様を実行する下位作業ですか、それとも新しい価値や変更を定義するFeature Requestですか？

回答を得るまで複数テンプレートの本文を作らず、Issueも作成しない。

## 判定例

| 依頼                                                                 | 選択            | 理由                       |
| -------------------------------------------------------------------- | --------------- | -------------------------- |
| 既存の支払い登録が保存できなくなった                                 | Bug Report      | 既存の期待動作が壊れている |
| Issueで確定した支払い候補取得処理を実装する                          | Task            | 確定済み成果の下位作業     |
| よくある支払いを表示し、選択内容をフォームへ入力できる機能を作成する | Feature Request | 新しい価値を定義するIssue  |
| よくある支払いを表示する案を要望として残す                           | Feature Request | 新しい価値を定義するIssue  |
