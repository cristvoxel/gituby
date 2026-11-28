import { ref } from 'vue'
import { useLibrary } from '@/stores/library'
import { useToast } from './useToast'
import { addPending, removePending } from '@/stores/pending'
import { fetchLinkMeta, humanize, urlKey, type LinkMeta } from '@/lib/meta'
import type { RepoRef } from '@/lib/repo'
import { defaultArt, UNSORTED_COLOR } from '@/lib/art'
import { plural, sleep, uid } from '@/lib/utils'
import type { LinkItem } from '@/types'

/**
 * Núcleo común para guardar repositorios, tanto al pegar un enlace (Ctrl+V) como desde la búsqueda de GitHub:
 * muestra una card-esqueleto por repositorio, un aviso inferior con el progreso y va sustituyendo cada
 * esqueleto por la card real en cuanto está lista.
 */

export interface RepoInput {
  repo: RepoRef
  /** Descripción ya conocida (la búsqueda de GitHub la trae); si falta se lee de la página */
  description?: string
  /** El repositorio ya se sabe que existe (viene de la API): un 404 de la página no lo invalida */
  known?: boolean
}

export interface SaveOptions {
  collectionId: string | null
}

const CONCURRENCY = 4
const MIN_VISIBLE_MS = 600
/** Tiempo máximo: base + un poco por repositorio. Pasado esto se corta con un error en vez de colgarse. */
const GUARD_BASE_MS = 20_000
const GUARD_PER_REPO_MS = 1_500

/** Reactivo: la UI lo usa para desactivar botones mientras hay un guardado en curso */
export const saving = ref(false)
/** Enlaces que ya se están guardando, para no crear dos veces la misma card */
const queued = new Set<string>()

export const isSaving = () => saving.value
export const isQueued = (url: string) => queued.has(urlKey(url))

type Outcome = 'ok' | 'soft' | 'missing'

/** Imagen de portada generada por GitHub para cualquier repositorio (por si no se puede leer la página) */
const openGraphFallback = (path: string) => `https://opengraph.githubassets.com/1/${path}`

export async function saveRepos(inputs: RepoInput[], opts: SaveOptions): Promise<boolean> {
  if (saving.value || !inputs.length) return false
  saving.value = true

  const lib = useLibrary()
  const toast = useToast()
  const total = inputs.length
  const single = total === 1
  const allKnown = inputs.every((i) => i.known)

  const target = lib.collectionById(opts.collectionId)
  const collectionId = target?.id ?? null
  const collectionName = target?.name ?? 'Sin clasificar'

  // Se lleva al usuario a la vista donde van a aparecer las cards, para que vea los esqueletos ahí
  lib.resetFilters()
  const view = lib.nav.value
  if (view !== 'all' && view !== (collectionId ? `col:${collectionId}` : 'unsorted')) {
    lib.nav.value = collectionId ? (`col:${collectionId}` as typeof view) : 'unsorted'
  }

  const keys = inputs.map((i) => urlKey(i.repo.url))
  keys.forEach((k) => queued.add(k))
  const skeletons = inputs.map((i) => ({
    id: uid(),
    path: i.repo.path,
    title: humanize(i.repo.name) || i.repo.name,
    badge: collectionName,
    color: target?.color ?? UNSORTED_COLOR,
  }))
  addPending(skeletons)

  const ctrl = new AbortController()
  let timedOut = false
  const guard = setTimeout(() => {
    timedOut = true
    ctrl.abort()
  }, GUARD_BASE_MS + total * GUARD_PER_REPO_MS)
  // Se resuelve al cancelar o al agotarse el tiempo, aunque la red no responda
  const aborted = new Promise<false>((resolve) => ctrl.signal.addEventListener('abort', () => resolve(false), { once: true }))

  const loadingToast = (done: number) => ({
    tone: 'loading' as const,
    message: single ? (allKnown ? 'Añadiendo repositorio' : 'Validando repositorio') : `Añadiendo ${total} repositorios`,
    highlight: single ? inputs[0].repo.path : `${done} de ${total}`,
    actionLabel: 'Cancelar',
    onAction: () => ctrl.abort(),
  })
  const toastId = toast.push(loadingToast(0))

  const created: LinkItem[] = []
  let missing = 0
  let done = 0
  // Tiempo mínimo antes de mostrar el primer resultado, para que el aviso se alcance a leer
  const minVisible = sleep(MIN_VISIBLE_MS)

  async function handle(i: number) {
    const { repo, description, known } = inputs[i]
    let meta: LinkMeta | undefined
    let outcome: Outcome = 'ok'
    try {
      meta = await fetchLinkMeta(repo.url, ctrl.signal)
    } catch (e) {
      // 404: no existe (o es privado). Cualquier otro fallo (sin red, límite de peticiones…) no lo invalida.
      outcome = !known && /HTTP (404|410)\b/.test(String((e as Error)?.message)) ? 'missing' : 'soft'
    }
    await minVisible
    if (ctrl.signal.aborted) return

    // El esqueleto se quita en el mismo instante en que entra la card real
    removePending([skeletons[i].id])
    if (outcome === 'missing') missing++
    else {
      const id = uid()
      const image = meta?.image || (known ? openGraphFallback(repo.path) : '')
      created.push(
        lib.addLink(
          {
            id,
            url: repo.url,
            title: humanize(repo.name) || meta?.title || repo.name,
            description: description || meta?.description || '',
            tags: [],
            collectionId,
            coverMode: image ? 'repo' : 'auto',
            art: defaultArt(id),
            repoImage: image || undefined,
            favorite: false,
          },
          { silent: true },
        ),
      )
    }
    done++
    if (!single && done < total) toast.update(toastId, loadingToast(done))
  }

  try {
    let next = 0
    const workers = Array.from({ length: Math.min(CONCURRENCY, total) }, async () => {
      while (!ctrl.signal.aborted) {
        const i = next++
        if (i >= total) return
        await handle(i)
      }
    })
    const finished = await Promise.race([Promise.all(workers).then(() => true as const), aborted])

    if (!finished) {
      // Cancelado por el usuario: el aviso ya se cerró. Si fue por tiempo, se explica.
      if (timedOut) {
        toast.update(toastId, { tone: 'error', message: 'No se pudo completar: tardó demasiado', duration: 5000 })
      }
      return false
    }

    if (!created.length) {
      toast.update(toastId, {
        tone: 'error',
        message: single ? 'No se encontró el repositorio' : 'No se encontró ninguno de los repositorios',
        highlight: single ? inputs[0].repo.path : undefined,
        duration: 5000,
      })
      return false
    }

    toast.update(toastId, {
      tone: 'success',
      message:
        created.length === 1 ? 'Repositorio guardado en' : `${plural(created.length, 'repositorio guardado', 'repositorios guardados')} en`,
      highlight: collectionName + (missing ? ` · ${missing} no encontrado${missing > 1 ? 's' : ''}` : ''),
      actionLabel: 'Deshacer',
      onAction: () => lib.discardLinks(created.map((l) => l.id)),
    })
    return true
  } catch {
    toast.update(toastId, { tone: 'error', message: 'No se pudo guardar el repositorio', duration: 5000 })
    return false
  } finally {
    clearTimeout(guard)
    removePending(skeletons.map((s) => s.id))
    keys.forEach((k) => queued.delete(k))
    saving.value = false
  }
}
