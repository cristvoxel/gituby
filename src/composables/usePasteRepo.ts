import { useLibrary } from '@/stores/library'
import { useToast } from './useToast'
import { isQueued, isSaving, saveRepos } from './useSaveRepos'
import { normalizeUrl, urlKey } from '@/lib/meta'
import { parseRepo, type RepoRef } from '@/lib/repo'

const MAX_PER_PASTE = 8
/** Separación mínima entre dos pegados (los repetidos de la tecla Ctrl+V se ignoran) */
const COOLDOWN_MS = 800

let lastAt = 0

/** Hay un guardado en curso: mientras dure no se acepta otro pegado */
export const isPasting = isSaving

function cleanToken(t: string): string {
  return t.replace(/^[<("'[]+/, '').replace(/[>)"'\],;]+$/, '')
}

/**
 * Crea cards a partir de lo que se pega en la pantalla principal (Ctrl/⌘ + V).
 * Solo actúa si el texto son enlaces de GitHub o GitLab a un repositorio; guarda en la colección
 * activa (o en «Sin clasificar» desde Todos, Favoritos o Sin clasificar). El progreso (esqueleto de
 * la card y aviso inferior) lo gestiona saveRepos, igual que en la búsqueda de GitHub.
 */
export async function pasteRepos(text: string): Promise<void> {
  if (isSaving()) return
  const now = Date.now()
  if (now - lastAt < COOLDOWN_MS) return
  lastAt = now

  const lib = useLibrary()
  const toast = useToast()

  const tokens = text.split(/\s+/).map(cleanToken).filter(Boolean)
  if (!tokens.length || tokens.length > 40) return
  // Solo se reacciona si lo pegado son enlaces; texto cualquiera se ignora
  if (!tokens.every((t) => parseRepo(t) || normalizeUrl(t))) return

  const repos: RepoRef[] = []
  const seen = new Set<string>()
  for (const t of tokens) {
    const r = parseRepo(t)
    if (!r || seen.has(urlKey(r.url))) continue
    seen.add(urlKey(r.url))
    repos.push(r)
  }

  if (!repos.length) {
    toast.push({ message: 'Ese enlace no es de un repositorio de GitHub o GitLab', tone: 'error', duration: 4200 })
    return
  }

  // Los que ya están guardados no se duplican
  const existing = repos.map((r) => lib.findByUrl(r.url)).filter((l): l is NonNullable<typeof l> => !!l)
  const fresh = repos.filter((r) => !lib.findByUrl(r.url) && !isQueued(r.url)).slice(0, MAX_PER_PASTE)

  if (!fresh.length) {
    if (!existing.length) return
    const first = existing[0]
    toast.push({
      message: existing.length === 1 ? 'Ya lo tienes guardado en' : 'Ya tenías guardados estos repositorios en',
      highlight: lib.collectionById(first.collectionId)?.name ?? 'Sin clasificar',
      tone: 'info',
      actionLabel: 'Ver',
      onAction: () => lib.revealLink(first.id),
    })
    return
  }

  // Destino: la colección que se está viendo; en Todos / Favoritos / Sin clasificar, sin clasificar
  const collectionId = lib.collectionById(lib.currentCollectionId.value)?.id ?? null
  await saveRepos(
    fresh.map((repo) => ({ repo })),
    { collectionId },
  )
}
