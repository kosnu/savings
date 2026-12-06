import type { ComponentProps } from "react"

import styles from "./Table.module.css"

function Root({ className, ...props }: ComponentProps<"table">) {
  return <table {...props} className={[styles.table, className].filter(Boolean).join(" ")} />
}
function Header(props: ComponentProps<"thead">) {
  return <thead {...props} />
}
function Body(props: ComponentProps<"tbody">) {
  return <tbody {...props} />
}
function Row(props: ComponentProps<"tr">) {
  return <tr {...props} />
}
function Cell({ align, ...props }: ComponentProps<"td"> & { align?: "left" | "center" | "right" }) {
  return <td {...props} style={{ textAlign: align, ...props.style }} />
}
function ColumnHeaderCell({
  align,
  ...props
}: ComponentProps<"th"> & { align?: "left" | "center" | "right" }) {
  return <th {...props} scope="col" style={{ textAlign: align, ...props.style }} />
}
function RowHeaderCell(props: ComponentProps<"th">) {
  return <th {...props} scope="row" />
}

export const Table = { Root, Header, Body, Row, Cell, ColumnHeaderCell, RowHeaderCell }
