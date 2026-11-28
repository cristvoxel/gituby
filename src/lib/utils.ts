export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

/** Hash determinista (FNV-1a) para elegir ilustraciones de forma estable */
export function hash(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export function normalizeText(s: string): string {
  return stripAccents(s).toLowerCase().trim()
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined
  return (...args: A) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), ms)
  }
}

/** "título, descripción e imagen" */
export function listEs(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  const last = items[items.length - 1]
  const head = items.slice(0, -1).join(', ')
  return `${head} ${/^[iíIÍ]/.test(last) ? 'e' : 'y'} ${last}`
}

export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.userAgent)

export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
