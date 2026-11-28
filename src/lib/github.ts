import { isTauri } from './utils'

/* Cliente mínimo de la API pública de GitHub (sin cuenta ni token).
   Límites sin autenticar: 10 búsquedas por minuto y 60 consultas generales por hora. */

export interface GhRepo {
  id: number
  owner: string
  name: string
  fullName: string
  /** Enlace canónico https://github.com/usuario/repo */
  url: string
  description: string
  stars: number
  language: string | null
  /** Última actividad (ISO) */
  updatedAt: string
  avatar: string
  fork: boolean
  archived: boolean
}

export interface GhUser {
  login: string
  avatar: string
  type: 'User' | 'Organization'
  name?: string
  bio?: string
  /** Repositorios públicos (solo si se pidió el perfil completo) */
  repos?: number
}

export type GhErrorKind = 'rate' | 'notfound' | 'invalid' | 'network' | 'http'

export class GhError extends Error {
  kind: GhErrorKind
  /** Cuándo se restablece el límite (ms epoch), si GitHub lo indica */
  resetAt?: number

  constructor(kind: GhErrorKind, resetAt?: number) {
    super(kind)
    this.kind = kind
    this.resetAt = resetAt
  }
}

const cache = new Map<string, { data: unknown; hasNext: boolean }>()

async function api<T>(path: string, signal?: AbortSignal): Promise<{ data: T; hasNext: boolean }> {
  const hit = cache.get(path)
  if (hit) return hit as { data: T; hasNext: boolean }

  const doFetch: typeof fetch = isTauri() ? (await import('@tauri-apps/plugin-http')).fetch : window.fetch.bind(window)
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  if (isTauri()) headers['User-Agent'] = 'Gituby'

  let res: Response
  try {
    res = await doFetch('https://api.github.com' + path, { signal, headers })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new GhError('network')
  }

  if (!res.ok) {
    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get('x-ratelimit-reset'))
      const retry = Number(res.headers.get('retry-after'))
      throw new GhError('rate', retry ? Date.now() + retry * 1000 : reset ? reset * 1000 : undefined)
    }
    if (res.status === 404) throw new GhError('notfound')
    if (res.status === 422) throw new GhError('invalid')
    throw new GhError('http')
  }

  let data: T
  try {
    data = (await res.json()) as T
  } catch {
    throw new GhError('http')
  }
  const out = { data, hasNext: /rel="next"/.test(res.headers.get('link') ?? '') }
  cache.set(path, out)
  return out
}

/* ───────── Normalización ───────── */

interface RawRepo {
  id: number
  name: string
  full_name: string
  html_url: string
  description: string | null
  stargazers_count: number
  language: string | null
  pushed_at?: string
  updated_at: string
  fork: boolean
  archived: boolean
  owner: { login: string; avatar_url: string }
}

function repo(r: RawRepo): GhRepo {
  return {
    id: r.id,
    owner: r.owner.login,
    name: r.name,
    fullName: r.full_name,
    url: r.html_url,
    description: (r.description ?? '').trim(),
    stars: r.stargazers_count ?? 0,
    language: r.language,
    updatedAt: r.pushed_at ?? r.updated_at,
    avatar: r.owner.avatar_url,
    fork: !!r.fork,
    archived: !!r.archived,
  }
}

interface RawUser {
  login: string
  avatar_url: string
  type: string
  name?: string | null
  bio?: string | null
  public_repos?: number
}

function user(u: RawUser): GhUser {
  return {
    login: u.login,
    avatar: u.avatar_url,
    type: u.type === 'Organization' ? 'Organization' : 'User',
    name: u.name ?? undefined,
    bio: u.bio ?? undefined,
    repos: u.public_repos,
  }
}

/* ───────── Consultas ───────── */

export const SEARCH_PAGE = 20

export async function searchRepos(q: string, page = 1, signal?: AbortSignal) {
  const { data, hasNext } = await api<{ total_count: number; items: RawRepo[] }>(
    `/search/repositories?q=${encodeURIComponent(q)}&per_page=${SEARCH_PAGE}&page=${page}`,
    signal,
  )
  return { items: data.items.map(repo), total: data.total_count, hasMore: hasNext && page * SEARCH_PAGE < Math.min(data.total_count, 1000) }
}

export async function searchUsers(q: string, signal?: AbortSignal) {
  const { data } = await api<{ total_count: number; items: RawUser[] }>(
    `/search/users?q=${encodeURIComponent(q + ' in:login')}&per_page=12`,
    signal,
  )
  return { items: data.items.map(user), total: data.total_count }
}

export async function getUser(login: string, signal?: AbortSignal) {
  const { data } = await api<RawUser>(`/users/${encodeURIComponent(login)}`, signal)
  return user(data)
}

export const USER_PAGE = 100

export async function userRepos(login: string, page = 1, signal?: AbortSignal) {
  const { data, hasNext } = await api<RawRepo[]>(
    `/users/${encodeURIComponent(login)}/repos?per_page=${USER_PAGE}&sort=pushed&page=${page}`,
    signal,
  )
  return { items: data.map(repo), hasMore: hasNext }
}

/* ───────── Presentación ───────── */

/** Avatar a tamaño de miniatura (evita descargar la imagen grande) */
export function avatarSrc(url: string, size = 96): string {
  return url + (url.includes('?') ? '&' : '?') + `s=${size}`
}

/** 1.234 → "1,2 k" · 15.300 → "15 k" · 2.400.000 → "2,4 M" */
export function compact(n: number): string {
  if (n < 1000) return String(n)
  const fmt = (v: number, unit: string) => `${v >= 10 ? Math.round(v) : (Math.round(v * 10) / 10).toString().replace('.', ',')} ${unit}`
  return n < 1_000_000 ? fmt(n / 1000, 'k') : fmt(n / 1_000_000, 'M')
}

/** "hace 3 meses" */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  const unit = (n: number, one: string, many: string) => `hace ${n} ${n === 1 ? one : many}`
  if (s < 3600) return 'hace un momento'
  if (s < 86400) return unit(Math.floor(s / 3600), 'hora', 'horas')
  if (s < 86400 * 30) return unit(Math.floor(s / 86400), 'día', 'días')
  if (s < 86400 * 365) return unit(Math.floor(s / (86400 * 30)), 'mes', 'meses')
  return unit(Math.floor(s / (86400 * 365)), 'año', 'años')
}

const LANG_COLORS: Record<string, string> = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572a5',
  Java: '#b07219',
  'C#': '#178600',
  'C++': '#f34b7d',
  C: '#8a8a8a',
  Go: '#00add8',
  Rust: '#dea584',
  Ruby: '#701516',
  PHP: '#4f5d95',
  Swift: '#f05138',
  Kotlin: '#a97bff',
  Dart: '#00b4ab',
  Vue: '#41b883',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Shell: '#89e051',
  Lua: '#000080',
  GDScript: '#355570',
  GLSL: '#5686a5',
  HLSL: '#aace60',
  Jupyter: '#da5b0b',
  'Jupyter Notebook': '#da5b0b',
}
export const langColor = (lang: string | null) => (lang && LANG_COLORS[lang]) || '#9ca3af'
