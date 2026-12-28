import { useState, type ReactNode } from 'react'

interface Props<T> {
  items: T[]
  /** How many to show at first. */
  first: number
  /** What the hidden items are called, e.g. "directors". */
  noun: string
  className?: string
  children: (item: T, index: number) => ReactNode
}

/** A list that stays short until asked, so a file with hundreds of entries can't bury the page. */
export function ShowMore<T>({ items, first, noun, className, children }: Props<T>) {
  const [open, setOpen] = useState(false)
  // Hiding one or two items behind a button costs more than showing them.
  const cut = !open && items.length > first + 2
  return (
    <>
      <ul className={className}>{(cut ? items.slice(0, first) : items).map(children)}</ul>
      {cut && (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 font-medium text-brand-deep underline underline-offset-4 hover:text-ink">
          Show {items.length - first} more {noun}
        </button>
      )}
    </>
  )
}
