import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { useCallback, useEffect, useRef } from "react"

import type { PaymentId } from "../../../types/payment"

declare module "@tanstack/react-router" {
  interface HistoryState {
    homePaymentId?: string
  }
}

export function usePaymentDetailsState(from: "/" | "/payments") {
  const homePaymentId = useLocation({ select: (location) => location.state.homePaymentId })
  const routePaymentId = useParams({ strict: false, select: (params) => params.paymentId })
  const paymentIdParam = from === "/" ? homePaymentId : routePaymentId
  const navigate = useNavigate()
  const router = useRouter()
  const originRef = useRef<{
    href: string
    trigger: HTMLButtonElement
    scrollX: number
    scrollY: number
  } | null>(null)

  // 履歴を戻すとルーターが描画時に先頭へスクロールするため、その後で元の位置に戻す。
  useEffect(() => {
    return router.subscribe("onRendered", () => {
      const origin = originRef.current
      if (!origin || router.history.location.href !== origin.href) return

      originRef.current = null
      origin.trigger.focus({ preventScroll: true })
      window.scrollTo(origin.scrollX, origin.scrollY)
    })
  }, [router])

  const openPaymentDetails = useCallback(
    (paymentId: PaymentId, trigger: HTMLButtonElement) => {
      originRef.current = {
        href: router.history.location.href,
        trigger,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      }
      const details = {
        to: "/payments/details/$paymentId",
        params: { paymentId: String(paymentId) },
        search: true,
      } as const

      if (from === "/") {
        // 共有用の詳細URLを表示しつつ、この履歴ではホームを背景に保つ。
        void navigate({
          to: "/",
          search: true,
          state: { homePaymentId: String(paymentId) },
          mask: { ...details, unmaskOnReload: true },
          resetScroll: false,
        })
      } else {
        void navigate({ ...details, resetScroll: false })
      }
    },
    [from, navigate, router],
  )

  const onOpenChange = useCallback(
    (open: boolean) => {
      if (open) return

      if (router.history.canGoBack()) {
        router.history.back()
      } else {
        void navigate({
          from: "/payments",
          to: "/",
          search: ({ year, month }) => ({ year, month }),
          replace: true,
        })
      }
    },
    [navigate, router],
  )

  return {
    open: paymentIdParam !== undefined,
    selectedPaymentId: toPaymentId(paymentIdParam),
    openPaymentDetails,
    onOpenChange,
  }
}

function toPaymentId(paymentIdParam: string | undefined): PaymentId | null {
  const paymentId = Number(paymentIdParam)

  if (Number.isSafeInteger(paymentId) && paymentId > 0) {
    return paymentId
  }

  return null
}
