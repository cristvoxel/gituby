export type RepoHost = 'github' | 'gitlab'

export interface RepoRef {
  host: RepoHost
  /** "usuario/repo" (en GitLab puede incluir subgrupos: "grupo/sub/proyecto") */
  path: string
  /** Nombre del repositorio, sin ".git" */
  name: string
  /** Enlace canónico, sin ramas, archivos ni parámetros */
  url: string
}

/** Primeros segmentos de github.com que son páginas del sitio y no usuarios u organizaciones */
const GITHUB_RESERVED = new Set([
  'about', 'apps', 'codespaces', 'collections', 'contact', 'customer-stories', 'enterprise', 'events', 'explore',
  'features', 'issues', 'login', 'logout', 'marketplace', 'new', 'notifications', 'orgs', 'pricing', 'pulls',
  'readme', 'search', 'security', 'settings', 'signup', 'site', 'sponsors', 'stars', 'topics', 'trending', 'users',
  'watching',
])
const GITLAB_RESERVED = new Set(['-', 'admin', 'api', 'dashboard', 'explore', 'groups', 'help', 'projects', 'search', 'snippets', 'users'])

/** En GitLab el proyecto termina donde empieza una sección (/-/tree/…, /issues, …) */
const GITLAB_SECTIONS = new Set([
  '-', 'tree', 'blob', 'raw', 'issues', 'merge_requests', 'commit', 'commits', 'releases', 'wikis', 'tags', 'branches',
  'pipelines', 'compare', 'archive',
])

const SEGMENT = /^[A-Za-z0-9._-]+$/

/**
 * Reconoce un repositorio de GitHub o GitLab. Acepta "https://github.com/u/r", "github.com/u/r",
 * enlaces a ramas o archivos (/tree/main, /blob/…), ".git" al final y la forma SSH git@github.com:u/r.git.
 * Devuelve null para cualquier otra cosa: perfiles, páginas del sitio u otros dominios.
 */
export function parseRepo(input: string): RepoRef | null {
  let v = input.trim()
  const ssh = v.match(/^git@(github\.com|gitlab\.com):(.+)$/i)
  if (ssh) v = `https://${ssh[1]}/${ssh[2]}`
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v

  let u: URL
  try {
    u = new URL(v)
  } catch {
    return null
  }
  const hostname = u.hostname.toLowerCase().replace(/^www\./, '')
  const host: RepoHost | null = hostname === 'github.com' ? 'github' : hostname === 'gitlab.com' ? 'gitlab' : null
  if (!host) return null

  let segs: string[]
  try {
    segs = u.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  } catch {
    return null
  }

  if (host === 'github') segs = segs.slice(0, 2)
  else {
    const cut = segs.findIndex((s, i) => i >= 2 && GITLAB_SECTIONS.has(s))
    if (cut !== -1) segs = segs.slice(0, cut)
  }
  if (segs.length < 2) return null
  if (host === 'github' ? GITHUB_RESERVED.has(segs[0].toLowerCase()) : GITLAB_RESERVED.has(segs[0].toLowerCase())) return null

  segs[segs.length - 1] = segs[segs.length - 1].replace(/\.git$/i, '')
  if (!segs.every((s) => SEGMENT.test(s) && s !== '.' && s !== '..')) return null

  const path = segs.join('/')
  return {
    host,
    path,
    name: segs[segs.length - 1],
    url: `https://${host}.com/${path}`,
  }
}
