import { useEffect, useState } from 'react'

const probeCache = new Map<string, boolean>()

/**
 * Quietly probes whether a GLB asset exists in public/models/ before invoking useGLTF,
 * so missing optional models fall back cleanly with zero React/Three crash errors.
 */
export function useModelAvailable(url: string): boolean {
  const [available, setAvailable] = useState<boolean>(() => probeCache.get(url) ?? false)

  useEffect(() => {
    if (probeCache.has(url)) {
      setAvailable(probeCache.get(url)!)
      return
    }
    let cancelled = false
    fetch(url, { method: 'HEAD' })
      .then((res) => {
        const contentType = res.headers.get('content-type') || ''
        // Ignore Vite's index.html SPA fallback on missing static files
        const isModel =
          res.ok && !contentType.includes('text/html')
        probeCache.set(url, isModel)
        if (!cancelled) setAvailable(isModel)
      })
      .catch(() => {
        probeCache.set(url, false)
        if (!cancelled) setAvailable(false)
      })
    return () => {
      cancelled = true
    }
  }, [url])

  return available
}
