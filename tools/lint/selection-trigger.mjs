import { fileURLToPath } from "node:url"

import { definePlugin, defineRule } from "vite-plus/lint/plugins"

const source = fileURLToPath(new URL("../../apps/web/src/", import.meta.url))
const shared = fileURLToPath(
  new URL(
    "../../apps/web/src/components/inputs/SelectionTrigger/SelectionTrigger.tsx",
    import.meta.url,
  ),
)

const useShared = defineRule({
  meta: {
    messages: {
      useShared: "候補・選択の開閉には components/inputs/SelectionTrigger を使ってください。",
    },
  },
  create(context) {
    if (!context.filename.startsWith(source) || context.filename === shared) return {}

    const primitives = new Set()
    const namespaces = new Set()
    const isSelection = (name) => name === "Select" || name === "Combobox"

    function isPrimitive(node) {
      if (node.type === "ConditionalExpression") {
        if (isPrimitive(node.consequent)) return true
        return isPrimitive(node.alternate)
      }
      if (node.type === "Identifier" || node.type === "JSXIdentifier") {
        return primitives.has(node.name)
      }
      return namespaces.has(node.object?.name) && isSelection(node.property?.name)
    }

    function report(node) {
      context.report({ node, messageId: "useShared" })
    }

    function checkTrigger(node) {
      if ((node.property.name ?? node.property.value) === "Trigger" && isPrimitive(node.object)) {
        report(node)
      }
    }

    return {
      Program({ body }) {
        for (const node of body) {
          if (node.type !== "ImportDeclaration" || node.importKind === "type") continue
          if (!/^@base-ui\/react(?:\/(?:select|combobox))?$/.test(node.source.value)) continue
          for (const spec of node.specifiers) {
            if (spec.type === "ImportNamespaceSpecifier") namespaces.add(spec.local.name)
            if (isSelection(spec.imported?.name)) primitives.add(spec.local.name)
          }
        }
      },
      JSXOpeningElement({ name }) {
        if (name.type === "JSXMemberExpression") checkTrigger(name)
      },
      MemberExpression: checkTrigger,
      VariableDeclarator({ id, init }) {
        if (!init || !isPrimitive(init)) return
        if (id.type === "Identifier") primitives.add(id.name)
        if (id.type !== "ObjectPattern") return
        for (const prop of id.properties) {
          if ((prop.key?.name ?? prop.key?.value) === "Trigger") report(prop)
        }
      },
      JSXAttribute(node) {
        const value = node.value?.expression ?? node.value
        if (node.name.name === "aria-haspopup" && value?.value === "listbox") report(node)
        if (
          node.name.name === "role" &&
          value?.value === "combobox" &&
          node.parent.name.name === "button"
        )
          report(node)
      },
    }
  },
})

export default definePlugin({
  meta: { name: "selection-trigger" },
  rules: { "use-shared": useShared },
})
