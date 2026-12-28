import { useId } from 'react'

interface Props<T extends string> {
  label: string
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
}

/** A two- or three-way switch built on radio buttons, so arrow keys and screen readers work without extra code. */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  const name = useId()
  return (
    <fieldset className="inline-flex shrink-0 rounded-lg bg-wash p-0.5 ring-1 ring-line">
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <label key={o.value} className="cursor-pointer">
          <input type="radio" name={name} className="peer sr-only" checked={o.value === value} onChange={() => onChange(o.value)} />
          <span className="block rounded-md px-3 py-2 text-sm whitespace-nowrap max-[360px]:px-2 leading-none font-medium text-soft peer-checked:bg-white peer-checked:text-ink peer-checked:shadow-sm peer-checked:ring-1 peer-checked:ring-line peer-focus-visible:outline-2 peer-focus-visible:outline-brand-deep hover:text-ink">
            {o.label}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
