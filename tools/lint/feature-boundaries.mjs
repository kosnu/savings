import { existsSync } from "node:fs"
import { basename, dirname, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { definePlugin, defineRule } from "vite-plus/lint/plugins"

const webRoot = fileURLToPath(new URL("../../apps/web/", import.meta.url))
const featuresRoot = resolve(webRoot, "src/features")

const publicImports = defineRule({
  meta: {
    messages: {
      usePublicEntry: "別 feature の内部ファイルです。{{feature}} の公開エントリを使ってください。",
    },
  },
  create(context) {
    const [feature, ...filePath] = relative(featuresRoot, context.filename).split(sep)
    if (feature === ".." || filePath.length === 0) return {}

    function checkImport(source) {
      if (source?.type !== "Literal" || typeof source.value !== "string") return

      const [specifier] = source.value.split(/[?#]/, 1)
      const base = specifier.startsWith("/src/") ? webRoot : dirname(context.filename)
      const path = specifier.startsWith("/src/") ? `.${specifier}` : specifier
      if (!/^\.{1,2}(?:\/|$)/.test(path)) return

      const [targetFeature, ...targetPath] = relative(featuresRoot, resolve(base, path)).split(sep)
      if (targetFeature === ".." || targetFeature === feature || targetPath.length === 0) return
      if (targetPath.length === 1 && /^index(?:\.[jt]sx?)?$/.test(targetPath[0])) return

      context.report({
        node: source,
        messageId: "usePublicEntry",
        data: { feature: targetFeature },
      })
    }

    return {
      ImportDeclaration: (node) => checkImport(node.source),
      ExportNamedDeclaration: (node) => checkImport(node.source),
      ExportAllDeclaration: (node) => checkImport(node.source),
      ImportExpression: (node) => checkImport(node.source),
      TSImportType: (node) => checkImport(node.source),
      TSExternalModuleReference: (node) => checkImport(node.expression),
    }
  },
})

const componentEntry = defineRule({
  meta: {
    messages: {
      useImplementation:
        "コンポーネントの公開口から再エクスポートできるのは ./{{name}} の定義だけです。",
    },
  },
  create(context) {
    if (basename(context.filename) !== "index.ts") return {}
    const dir = dirname(context.filename)
    const [area, ...parts] = relative(resolve(webRoot, "src"), dir).split(sep)
    if (!["app", "components", "features"].includes(area)) return {}
    if (area === "features" && parts.length === 1) return {}
    const name = basename(dir)
    const implementation = resolve(dir, name)
    if (!existsSync(`${implementation}.tsx`)) return {}

    function check(source, node) {
      if (!source) return
      const path = source.startsWith("/src/")
        ? resolve(webRoot, `.${source}`)
        : resolve(dir, source)
      if (source.startsWith(".") || source.startsWith("/src/")) {
        if (path === `${implementation}.tsx`) return
        if (
          [implementation, `${implementation}.js`, `${implementation}.jsx`].includes(path) &&
          !existsSync(`${implementation}.ts`) &&
          !existsSync(`${implementation}.js`) &&
          !existsSync(`${implementation}.jsx`)
        )
          return
      }
      context.report({ node, messageId: "useImplementation", data: { name } })
    }

    return {
      Program({ body }) {
        const imports = new Map()
        for (const node of body) {
          if (node.type !== "ImportDeclaration") continue
          for (const spec of node.specifiers) imports.set(spec.local.name, node.source.value)
        }
        for (const node of body) {
          if (node.type === "ExportDefaultDeclaration" && node.declaration.type === "Identifier") {
            check(imports.get(node.declaration.name), node)
          }
          if (node.type !== "ExportNamedDeclaration" && node.type !== "ExportAllDeclaration")
            continue
          if (node.source) {
            check(node.source.value, node.source)
            continue
          }
          for (const spec of node.specifiers) check(imports.get(spec.local.name), spec)
        }
      },
    }
  },
})

export default definePlugin({
  meta: { name: "feature-boundaries" },
  rules: { "public-imports": publicImports, "component-entry": componentEntry },
})
