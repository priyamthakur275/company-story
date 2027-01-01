import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildStory, type FiguresView } from '../../engine'
import { sample, TODAY } from '../../engine/__tests__/helpers'
import { SAMPLES } from '../../samples'
import { problemId } from '../anchors'
import { ProblemState } from '../ProblemState'
import { StoryPage } from '../StoryPage'

const nothing = () => {}

/** What a visitor gets for this input: the story, or the page that explains why there isn't one. */
function render(input: unknown, view: FiguresView = 'adjusted'): string {
  const result = buildStory(input, { today: TODAY, view })
  return renderToStaticMarkup(
    result.status === 'ok'
      ? <StoryPage story={result.story} sourceName={null} onViewChange={nothing} onOpenFile={nothing} onReset={nothing} />
      : <ProblemState {...result.problem} actions={[{ label: 'Open another file', onClick: nothing }]} />,
  )
}

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

afterEach(() => { vi.unstubAllGlobals() })

describe('the page', () => {
  it('shows every problem the engine found', () => {
    const result = buildStory(sample, { today: TODAY })
    if (result.status !== 'ok') throw new Error('The sample should tell a story')
    const html = render(sample)
    expect(result.story.findings).toHaveLength(9)
    for (const f of result.story.findings) expect(html).toContain(`id="${problemId(f.key)}"`)
  })

  it('has somewhere to land for every link within the page', () => {
    const html = render(sample)
    const targets = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1])
    expect(targets.length).toBeGreaterThan(8)
    for (const id of targets) expect(html).toContain(`id="${id}"`)
  })

  it('changes the key figures with the Adjusted / As filed switch', () => {
    expect(plain(render(sample, 'adjusted'))).toContain('+26.2%')
    expect(plain(render(sample, 'as-filed'))).not.toContain('+26.2%')
  })

  it.each(SAMPLES.map((s) => s.name))('%s: shows readable text, with no raw code values', async (name) => {
    // One test file is made from the original filings, which the browser fetches.
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(sample, null, 2)))
    const text = plain(render(await SAMPLES.find((s) => s.name === name)!.text()))
    expect(text.length).toBeGreaterThan(40)
    expect(text).not.toMatch(/\bNaN\b|\bundefined\b|\bnull\b|\[object/)
  })
})
