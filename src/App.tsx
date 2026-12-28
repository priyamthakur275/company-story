import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileDrawer } from './components/FileDrawer'
import { ProblemState } from './components/ProblemState'
import { StoryPage } from './components/StoryPage'
import { buildStory, type FiguresView } from './engine'
import { loadOriginal } from './samples'

/** `name` is null for the original filings. `id` changes on every load, so the page starts fresh. */
type Source = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; id: number; text: string; name: string | null }

export function App() {
  const [source, setSource] = useState<Source>({ status: 'loading' })
  const [view, setView] = useState<FiguresView>('adjusted')
  const [drawer, setDrawer] = useState(false)

  const show = useCallback((text: string, name: string | null) => {
    setSource({ status: 'ready', id: Date.now(), text, name })
    setView('adjusted')
    setDrawer(false)
    window.scrollTo(0, 0)
  }, [])
  const reset = useCallback((signal?: AbortSignal) => {
    loadOriginal(signal)
      .then((text) => show(text, null))
      .catch(() => { if (!signal?.aborted) { setDrawer(false); setSource({ status: 'failed' }) } })
  }, [show])

  useEffect(() => {
    const request = new AbortController()
    reset(request.signal)
    return () => request.abort()
  }, [reset])

  // Text stays text until the engine reads it, so a broken file is explained in one place.
  const text = source.status === 'ready' ? source.text : null
  const result = useMemo(() => (text === null ? null : buildStory(text, { view })), [text, view])

  useEffect(() => {
    document.title = result?.status === 'ok' ? `${result.story.company}: the story in its filings` : 'A company’s story'
  }, [result])

  const openFile = { label: 'Open another file', onClick: () => setDrawer(true) }
  const original = { label: 'Back to Tarangini Packaging', onClick: () => reset() }

  let page
  if (source.status === 'failed') {
    page = <ProblemState title="The filings didn’t load" detail="Check your connection, then try again." actions={[{ label: 'Try again', onClick: () => reset() }, openFile]} />
  } else if (source.status === 'loading' || !result) {
    page = <p role="status" className="px-5 py-24 text-center text-soft">Reading the filings…</p>
  } else if (result.status !== 'ok') {
    page = (
      <ProblemState company={result.status === 'empty' ? result.company : null} title={result.problem.title} detail={result.problem.detail}
        excerpt={result.problem.excerpt} actions={source.name === null ? [openFile] : [openFile, original]} />
    )
  } else {
    page = <StoryPage key={source.id} story={result.story} sourceName={source.name} onViewChange={setView} onOpenFile={openFile.onClick} onReset={original.onClick} />
  }
  return <>{page}<FileDrawer open={drawer} onClose={() => setDrawer(false)} onLoad={show} onReset={original.onClick} /></>
}
