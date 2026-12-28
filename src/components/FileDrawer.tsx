import { FileUp, X } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { SAMPLES } from '../samples'

interface Props {
  open: boolean
  onClose: () => void
  /** Hands over raw text. Whatever is wrong with it, the page explains, so there is one place for errors. */
  onLoad: (text: string, name: string) => void
  onReset: () => void
}

/** Reading a huge file would freeze the tab before the engine could reject it. */
const MAX_BYTES = 20_000_000

export function FileDrawer({ open, onClose, onLoad, onReset }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [pasted, setPasted] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [over, setOver] = useState(false)

  useEffect(() => {
    if (open) { setProblem(null); dialog.current?.showModal() } else dialog.current?.close()
  }, [open])

  const load = async (name: string, read: () => string | Promise<string>) => {
    try {
      onLoad(await read(), name)
    } catch {
      setProblem(`${name} couldn’t be opened. Try again, or paste its contents below.`)
    }
  }
  const take = (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_BYTES) setProblem(`${file.name} is too large. One company’s filings should be well under 5 MB.`)
    else void load(file.name, () => file.text())
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }

  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => { if (e.target === dialog.current) onClose() }} aria-labelledby="drawer-title"
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md overflow-y-auto bg-white text-ink shadow-2xl backdrop:bg-ink/40">
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <h2 id="drawer-title" className="text-2xl font-semibold tracking-tight">Open another file</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-m-2 rounded-md p-2 text-soft hover:bg-wash hover:text-ink"><X size={22} /></button>
        </div>
        <p className="mt-2 text-soft">Use a filings file in the same format. It stays in your browser and is not uploaded.</p>
        {problem && <p role="alert" className="mt-4 rounded-md bg-caution-wash px-3 py-2 wrap-anywhere text-caution">{problem}</p>}

        <label onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}
          className={`mt-6 flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-7 text-center hover:border-brand-deep has-focus-visible:border-brand-deep ${over ? 'border-brand-deep bg-[#f3ebf5]' : 'border-[#b8c2cc]'}`}>
          <FileUp size={24} aria-hidden className="text-brand-deep" />
          <span><span className="font-semibold text-brand-deep underline underline-offset-4">Choose a JSON file</span> or drop it here</span>
          <input type="file" accept=".json,application/json,text/plain" className="sr-only" onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
        </label>

        <form className="mt-7" onSubmit={(e) => { e.preventDefault(); onLoad(pasted, 'Pasted text') }}>
          <label htmlFor="paste" className="font-semibold">Or paste the JSON</label>
          <textarea id="paste" value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} spellCheck={false}
            placeholder={'{ "company": "…", "filings": [ … ] }'}
            className="mt-2 block w-full resize-y rounded-md border border-[#8896a3] px-3 py-2 placeholder:text-[#6b7885]" />
          <button type="submit" className="mt-3 rounded-md bg-brand-deep px-4 py-2.5 font-medium text-white hover:bg-ink">Read pasted text</button>
        </form>

        <h3 className="mt-8 font-semibold">Try a test file</h3>
        <ul className="mt-1">
          <li><Choice name="Tarangini Packaging" hint="The original filings" onClick={onReset} /></li>
          {SAMPLES.map((s) => <li key={s.name}><Choice name={s.name} hint={s.hint} onClick={() => void load(s.name, s.text)} /></li>)}
        </ul>
      </div>
    </dialog>
  )
}

const Choice = ({ name, hint, onClick }: { name: string; hint: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="block w-full border-b border-line py-3 text-left hover:bg-wash">
    <span className="font-medium text-brand-deep">{name}</span>
    <span className="block text-sm text-soft">{hint}</span>
  </button>
)
