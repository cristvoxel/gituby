import { isTauri } from './utils'
import { parseRepo } from './repo'

/** ok = responde · broken = ya no existe (404/410) · unknown = no se pudo saber (sin red, límite de peticiones, error del servidor…) */
export type LinkStatus = 'ok' | 'broken' | 'unknown'

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

/** Dirección que se consulta: GitHub y cualquier otra web, su propia página; GitLab, su API (sus páginas redirigen al login y no dan 404). */
function probeUrl(url: string): string {
  const ref = parseRepo(url)
  if (ref?.host === 'gitlab') return `https://gitlab.com/api/v4/projects/${encodeURIComponent(ref.path)}`
  return ref?.url ?? url
}

function judge(status: number): LinkStatus | 'retry' {
  if (status === 404 || status === 410) return 'broken'
  if (status >= 200 && status < 400) return 'ok'
  if (status === 400 || status === 403 || status === 405 || status === 501) return 'retry' // algunos servidores rechazan HEAD
  return 'unknown' // 429, 5xx…: no se marca como roto por un fallo pasajero
}

/**
 * Comprueba si un enlace sigue existiendo. Solo el 404/410 cuenta como «roto»: si no hay conexión, GitHub limita las
 * peticiones o el servidor falla, el resultado es «unknown» y el enlace se deja como estaba.
 * En la app de escritorio usa el plugin HTTP de Tauri (sin CORS); en el navegador de desarrollo suele fallar → unknown.
 */
export async function checkLink(url: string, signal?: AbortSignal): Promise<LinkStatus> {
  const doFetch: typeof fetch = isTauri() ? (await import('@tauri-apps/plugin-http')).fetch : window.fetch.bind(window)
  const target = probeUrl(url)

  const attempt = async (method: 'HEAD' | 'GET'): Promise<number | null> => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 10_000)
    const onAbort = () => ctrl.abort()
    signal?.addEventListener('abort', onAbort, { once: true })
    try {
      const res = await doFetch(target, { method, signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: '*/*' } })
      res.body?.cancel?.().catch(() => {}) // solo interesa el estado, no el contenido
      return res.status
    } catch {
      return null
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }

  const first = await attempt('HEAD')
  if (first === null) return 'unknown'
  const verdict = judge(first)
  if (verdict !== 'retry') return verdict

  const second = await attempt('GET')
  if (second === null) return 'unknown'
  const again = judge(second)
  return again === 'retry' ? 'unknown' : again
}
