import { useCallback, useEffect, useRef } from "react"

// #2202 の実機採取用。一度のタップを観測し、採取が終わってから表示する。
export function useCategorySelectTrace(id: string) {
  const recordOpenChange = useRef<(open: boolean) => void>(undefined)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("debug") !== "category-select") return
    const trigger = document.getElementById(id)
    const dialog = trigger?.closest('[role="dialog"]')
    if (!trigger || !dialog) return

    const amount = dialog.querySelector('input[inputmode="numeric"]')
    const viewport = window.visualViewport
    const listeners = new AbortController()
    const events: string[] = []
    const layouts: string[] = []
    let start: number | undefined
    let frame = 0
    let panel: HTMLPreElement | undefined
    let previousLayout = ""

    const listbox = () => document.getElementById(trigger.getAttribute("aria-controls") ?? "")
    const targetName = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return "other"
      if (trigger.contains(target)) return "category"
      if (target === amount) return "amount"
      if (listbox()?.contains(target)) return "list"
      return dialog.contains(target) ? "dialog" : "outside"
    }
    const line = (event: string) => `+${Math.round(performance.now() - (start ?? 0))} ${event}`
    const record = (event: string) => {
      if (start !== undefined) events.push(line(event))
    }

    // 座標は CSS px。入力値、ラベル、ID は採取しない。
    const bounds = (element: Element | null) => {
      const rect = element?.getBoundingClientRect()
      return rect ? [rect.top, rect.bottom].map(Math.round).join("..") : "-"
    }
    const size = () => {
      const visual = viewport
        ? [viewport.width, viewport.height, viewport.offsetTop].map(Math.round).join("/")
        : "-"
      return `W=${window.innerWidth}/${window.innerHeight} V=${visual}`
    }
    const sample = () => {
      const list = listbox()
      const layout =
        `A=${bounds(amount)} C=${bounds(trigger)} L=${bounds(list)} ${list?.getAttribute("data-side") ?? ""}`.trimEnd()
      if (layout !== previousLayout) {
        previousLayout = layout
        layouts.push(line(layout))
      }
      frame = requestAnimationFrame(sample)
    }
    const excerpt = (rows: string[], first: number, last: number) =>
      rows.length <= first + last
        ? rows
        : [...rows.slice(0, first), `… ${rows.length - first - last} 行省略`, ...rows.slice(-last)]

    const finish = () => {
      listeners.abort()
      cancelAnimationFrame(frame)
      recordOpenChange.current = undefined
      panel = document.createElement("pre")
      panel.textContent = [
        "カテゴリ診断 #2246 (+ms)",
        ...excerpt(events, 10, 6),
        "上端..下端 A=金額 C=カテゴリ L=一覧",
        ...excerpt(layouts, 5, 3),
        `終了 ${size()}`,
      ].join("\n")
      panel.style.cssText =
        "position:fixed;inset:auto 0 0;z-index:2147483647;margin:0;padding:6px;background:#161616;color:#fff;font:10px/1.2 monospace;white-space:pre-wrap;pointer-events:none"
      document.body.append(panel)
    }
    let timer: number | undefined

    const onPointer = (event: PointerEvent) => {
      if (
        start === undefined &&
        event.type === "pointerdown" &&
        targetName(event.target) === "category"
      ) {
        start = performance.now()
        record(`start ${size()} focus=${targetName(document.activeElement)}`)
        sample()
        timer = window.setTimeout(finish, 900)
      }
      record(
        `${event.type} ${targetName(event.target)} ${event.pointerType} ${event.clientX},${event.clientY}`,
      )
    }

    const capture = { capture: true, signal: listeners.signal }
    document.addEventListener("pointerdown", onPointer, capture)
    document.addEventListener("pointerup", onPointer, capture)
    document.addEventListener("pointercancel", onPointer, capture)
    document.addEventListener(
      "click",
      (event) => record(`click ${targetName(event.target)}`),
      capture,
    )
    document.addEventListener(
      "focusin",
      (event) => record(`focus ${targetName(event.target)}`),
      capture,
    )
    window.addEventListener("resize", () => record(`resize ${size()}`), capture)
    window.addEventListener("blur", () => record("window blur"), { signal: listeners.signal })
    viewport?.addEventListener("resize", () => record(`visual resize ${size()}`), capture)
    viewport?.addEventListener("scroll", () => record(`visual scroll ${size()}`), capture)
    recordOpenChange.current = (open) => record(open ? "open" : "close")

    return () => {
      listeners.abort()
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      panel?.remove()
      recordOpenChange.current = undefined
    }
  }, [id])

  return useCallback((open: boolean) => recordOpenChange.current?.(open), [])
}
