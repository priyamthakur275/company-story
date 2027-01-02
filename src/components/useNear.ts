import { useEffect, useState, type RefObject } from 'react'

/** Long enough for the words to settle, and soon enough that printing straight from the top still has the chart. */
const ANYWAY_AFTER_MS = 5000

/** True once the element is within a screen of view, or after a few seconds. It stays true. */
export function useNear(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (near || !element) return
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) setNear(true) }, { rootMargin: '100% 0px' })
    observer.observe(element)
    const timer = setTimeout(() => setNear(true), ANYWAY_AFTER_MS)
    return () => { observer.disconnect(); clearTimeout(timer) }
  }, [near, ref])
  return near
}
