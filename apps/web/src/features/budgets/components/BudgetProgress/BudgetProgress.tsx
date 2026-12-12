import { Progress } from "@base-ui/react/progress"
import { useTranslation } from "react-i18next"

import { toCurrency } from "../../../../utils/toCurrency"

import styles from "./BudgetProgress.module.css"

interface BudgetProgressProps {
  amount: number
  ariaLabel: string
  budget: number
  difference: string
}

export function BudgetProgress({ amount, ariaLabel, budget, difference }: BudgetProgressProps) {
  const { t } = useTranslation()
  // 0円予算でも未使用と超過を区別できるよう、進捗の上限は最低1円とする。
  const max = Math.max(1, budget)

  return (
    <Progress.Root
      aria-label={ariaLabel}
      getAriaValueText={() =>
        t("summary.budgetProgressValue", {
          amount: toCurrency(amount),
          budget: toCurrency(budget),
          difference,
        })
      }
      className={styles.track}
      max={max}
      value={amount}
    >
      <Progress.Indicator className={styles.indicator} data-over={amount > budget || undefined} />
    </Progress.Root>
  )
}
