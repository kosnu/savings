import type { ConsentDescription } from "@cloudflare/workers-oauth-provider"

import logoUrl from "../../web/public/icon-192.png?inline"
import type { Scope } from "./auth"

import buttonStyles from "../../web/src/components/buttons/ActionButton/ActionButton.module.css"
import buttonCss from "../../web/src/components/buttons/ActionButton/ActionButton.module.css?inline"
import controlStyles from "../../web/src/components/controlSize.module.css"
import controlCss from "../../web/src/components/controlSize.module.css?inline"
import themeCss from "../../web/src/providers/theme/theme.css?inline"
import pageCss from "./consent-page.css?inline"

const scopeLabels: Record<Scope, string> = {
  "household:read":
    "利用できる帳簿、カテゴリ、支払い、予算の参照 / Read accessible books, categories, payments and budgets",
  "payments:create": "個別に確認・承認した支払いの登録 / Record individually approved payments",
  "payments:update": "個別に確認・承認した支払いの変更 / Change individually approved payments",
  "payments:delete": "個別に承認した支払いの削除 / Delete individually approved payments",
}

function escape(value: string) {
  return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
}

export function consentPage(
  details: ConsentDescription,
  handle: string,
  options: readonly Scope[],
) {
  const buttonClass = `${controlStyles.control} ${buttonStyles.button}`
  return `<!doctype html>
<html lang="ja" class="burneto-theme">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Burneto | 連携の許可</title>
<script>document.documentElement.classList.toggle('dark', matchMedia('(prefers-color-scheme: dark)').matches)</script>
<style>${themeCss}\n${controlCss}\n${buttonCss}\n${pageCss}</style>
</head>
<body><main class="consent">
<header><img src="${logoUrl}" alt="" width="48" height="48"><h1>Burneto への連携 / Connect to Burneto</h1></header>
<section class="client" aria-label="連携先 / Client">
<p>連携先 / Client: <strong>${escape(details.clientName)}</strong></p>
<p>${details.clientDomain ? `公開元 / Publisher: ${escape(details.clientDomain)}` : "アプリ名は登録者の申告です / The client name is self-reported."}</p>
<p>接続先 / Redirect destination: <strong>${escape(details.redirectHost)}</strong></p>
${details.redirectIsLoopback ? '<p class="notice">自分で起動したローカルアプリの場合のみ続行してください / Continue only for a local app you started.</p>' : ""}
</section>
<form method="post" action="/authorize"><input type="hidden" name="handle" value="${escape(handle)}">
<fieldset><legend>許可する操作 / Permissions</legend>${options.map((scope) => `<label class="permission"><input type="checkbox" name="scope" value="${scope}"${scope === "payments:update" || scope === "payments:delete" ? "" : " checked"}><span>${escape(scopeLabels[scope])}</span></label>`).join("")}</fieldset>
<p class="notice">選択した操作だけが許可されます。一括操作はできません。 / Only selected operations are allowed. Bulk operations are not permitted.</p>
<div class="actions"><button class="${buttonClass}" data-accent-color="accent" data-size="3" data-variant="solid" name="decision" value="approve">許可してログイン / Allow and sign in</button>
<button class="${buttonClass}" data-accent-color="gray" data-size="3" data-variant="outline" name="decision" value="deny">拒否 / Deny</button></div>
</form></main></body></html>`
}
