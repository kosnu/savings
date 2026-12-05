import { Accordion as Primitive } from "@base-ui/react/accordion"
import { ChevronDownIcon as ChevronDown } from "@radix-ui/react-icons"
import type { ComponentProps } from "react"

import styles from "./Accordion.module.css"

function Accordion({ className, ...props }: Primitive.Root.Props & { className?: string }) {
  return (
    <Primitive.Root
      data-slot="accordion"
      className={[styles.accordionRoot, className].filter(Boolean).join(" ")}
      {...props}
    />
  )
}

function AccordionItem({
  className,
  ...props
}: ComponentProps<typeof Primitive.Item> & { className?: string }) {
  return (
    <Primitive.Item
      data-slot="accordion-item"
      className={[styles.accordionItem, className].filter(Boolean).join(" ")}
      {...props}
    />
  )
}

function AccordionTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Trigger> & { className?: string }) {
  return (
    <Primitive.Header className={styles.accordionHeader}>
      <Primitive.Trigger
        data-slot="accordion-trigger"
        className={[styles.accordionTrigger, className].filter(Boolean).join(" ")}
        {...props}
      >
        {children}
        <ChevronDown className={styles.accordionChevron} />
      </Primitive.Trigger>
    </Primitive.Header>
  )
}

function AccordionContent({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Panel> & { className?: string }) {
  return (
    <Primitive.Panel
      data-slot="accordion-content"
      className={[styles.accordionContent, className].filter(Boolean).join(" ")}
      {...props}
    >
      <div className={styles.accordionContentText}>{children}</div>
    </Primitive.Panel>
  )
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
