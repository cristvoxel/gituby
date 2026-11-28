import { isTauri } from './utils'

export interface LinkMeta {
  title: string
  description: string
  image: string
  found: { title: boolean; description: boolean; image: boolean }
}

/** Acepta "github.com/user/repo" o "https://…". Devuelve null si no parece un enlace web. */
export function normalizeUrl(input: string): string | null {
  let v = input.trim()
  if (!v) return null
  if (!/^https?:\/\//i.test(v)) {
    if (/\s/.test(v) || !v.includes('.')) return null
    v = 'https://' + v
  }
  try {
    const u = new URL(v)
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null
    return u.toString()
  } catch {
    return null
  }
}

/** Para comparar enlaces ignorando barra final y mayúsculas del host */
export function urlKey(url: string): string {
  try {
    const u = new URL(url)
    return (u.host + u.pathname).replace(/\/+$/, '').toLowerCase() + u.search
  } catch {
    return url.toLowerCase()
  }
}

export function humanize(slug: string): string {
  const words = slug
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[-_+]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

/** Título razonable cuando no se puede leer la página */
export function titleFromUrl(url: string): string {
  try {
    const u = new URL(url)
    const parts = u.pathname.split('/').filter(Boolean)
    if (/(^|\.)(github|gitlab)\.com$/.test(u.hostname) && parts.length >= 2) return humanize(parts[1])
    if (parts.length) return humanize(decodeURIComponent(parts[parts.length - 1]))
    return humanize(u.hostname.replace(/^www\./, '').split('.')[0])
  } catch {
    return ''
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
/** Algunas páginas (GitHub) publican el texto con entidades ya codificadas: &amp; se ve literal */
function decodeEntities(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e: string) => ENTITIES[e] ?? _)
}

function clean(s: string | null | undefined, max: number): string {
  return decodeEntities(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function parseMeta(html: string, baseUrl: string): LinkMeta {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const pick = (...selectors: string[]) => {
    for (const sel of selectors) {
      const v = doc.querySelector(sel)?.getAttribute('content')
      if (v && v.trim()) return v
    }
    return ''
  }

  let title = clean(
    pick('meta[property="og:title"]', 'meta[name="twitter:title"]') || doc.title,
    90,
  )
  let description = clean(
    pick(
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
      'meta[name="description"]',
    ),
    200,
  )
  let image = ''
  const rawImage = pick('meta[property="og:image"]', 'meta[name="twitter:image"]')
  if (rawImage) {
    try {
      const abs = new URL(rawImage, baseUrl)
      if (/^https?:$/.test(abs.protocol)) image = abs.toString()
    } catch {
      /* imagen inválida: se ignora */
    }
  }

  // Limpieza específica de GitHub / GitLab para que el título quede legible
  try {
    const u = new URL(baseUrl)
    const parts = u.pathname.split('/').filter(Boolean)
    if (/(^|\.)(github|gitlab)\.com$/.test(u.hostname) && parts.length >= 2) {
      title = humanize(parts[1])
      description = clean(
        description
          .replace(/\s*Contribute to [\w./-]+ development by creating an account on (GitHub|GitLab)\.?$/i, '')
          .replace(/\s+-\s+[\w.-]+\/[\w.-]+$/, ''),
        200,
      )
    }
  } catch {
    /* sin limpieza */
  }

  return {
    title,
    description,
    image,
    found: { title: !!title, description: !!description, image: !!image },
  }
}

/**
 * Lee solo el <head> de la respuesta: ahí están las etiquetas meta. Las páginas de GitHub/GitLab pesan
 * cientos de KB; cortar al llegar a </head> evita descargar y analizar el resto en el hilo principal.
 */
async function readHead(res: Response, limit = 400_000): Promise<string> {
  const reader = res.body?.getReader?.()
  if (!reader) return (await res.text()).slice(0, limit)
  const decoder = new TextDecoder()
  let html = ''
  try {
    while (html.length < limit) {
      const { done, value } = await reader.read()
      if (done) break
      html += decoder.decode(value, { stream: true })
      const end = html.search(/<\/head>/i)
      if (end !== -1) return html.slice(0, end + 7)
    }
    return html
  } finally {
    reader.cancel().catch(() => {})
  }
}

/**
 * Lee título, descripción e imagen de una URL.
 * En la app de escritorio usa el plugin HTTP de Tauri (sin CORS); en el navegador
 * de desarrollo usa fetch normal, que puede fallar por CORS (la UI lo tolera).
 */
export async function fetchLinkMeta(url: string, signal?: AbortSignal): Promise<LinkMeta> {
  const doFetch: typeof fetch = isTauri()
    ? (await import('@tauri-apps/plugin-http')).fetch
    : window.fetch.bind(window)

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 9000)
  const onAbort = () => ctrl.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const res = await doFetch(url, {
      signal: ctrl.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const html = await readHead(res)
    return parseMeta(html, res.url || url)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}
