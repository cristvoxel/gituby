import { computed, ref, watch } from 'vue'
import type {
  CardPrefs,
  Collection,
  DateRange,
  LinkDraft,
  LinkItem,
  NavKey,
  SortKey,
  ViewMode,
} from '@/types'
import { COLLECTION_COLORS, LEGACY_DEMO_COLLECTION_IDS, LEGACY_DEMO_LINK_PREFIX } from '@/lib/seed'
import { debounce, normalizeText, plural, uid, hostOf } from '@/lib/utils'
import { urlKey } from '@/lib/meta'
import { openInApp } from '@/composables/openLink'
import { useToast } from '@/composables/useToast'

const STORAGE_KEY = 'gituby:v1'

interface Persisted {
  links: LinkItem[]
  collections: Collection[]
  prefs?: { sort?: SortKey; view?: ViewMode; cards?: Partial<CardPrefs> }
}

/**
 * Quita los datos de ejemplo de versiones anteriores: los enlaces demo se eliminan y
 * los enlaces reales que estaban en una colección demo pasan a “Sin clasificar”.
 */
function dropLegacyDemo(p: Persisted): Persisted {
  const demo = new Set(LEGACY_DEMO_COLLECTION_IDS)
  return {
    ...p,
    collections: (p.collections ?? []).filter((c) => !demo.has(c.id)),
    links: (p.links ?? [])
      .filter((l) => !l.id.startsWith(LEGACY_DEMO_LINK_PREFIX))
      .map((l) => (l.collectionId && demo.has(l.collectionId) ? { ...l, collectionId: null } : l)),
  }
}

function load(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? dropLegacyDemo(JSON.parse(raw) as Persisted) : null
  } catch {
    return null
  }
}

const saved = load()
const toast = useToast()

/* ───────────── Estado ───────────── */
const links = ref<LinkItem[]>(saved?.links ?? [])
const collections = ref<Collection[]>(saved?.collections ?? [])
const sort = ref<SortKey>(saved?.prefs?.sort ?? 'recent')
const view = ref<ViewMode>(saved?.prefs?.view ?? 'grid')
const cardPrefs = ref<CardPrefs>({
  hideCollection: saved?.prefs?.cards?.hideCollection === true,
  hideTitle: saved?.prefs?.cards?.hideTitle === true,
  hideDescription: saved?.prefs?.cards?.hideDescription === true,
  hideTags: saved?.prefs?.cards?.hideTags === true,
})

const nav = ref<NavKey>('all')
const search = ref('')
const tagFilter = ref<string[]>([])
const onlyFavorites = ref(false)
const dateRange = ref<DateRange>('any')

const selected = ref<string[]>([])
const highlightId = ref<string | null>(null)
let highlightTimer: ReturnType<typeof setTimeout> | undefined

/* ───────────── Persistencia ───────────── */
const persist = debounce(() => {
  try {
    const data: Persisted = {
      links: links.value,
      collections: collections.value,
      prefs: { sort: sort.value, view: view.value, cards: { ...cardPrefs.value } },
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    toast.push({
      message: 'No se pudo guardar: el almacenamiento está lleno',
      tone: 'error',
      duration: 5000,
    })
  }
}, 250)

watch([links, collections, sort, view, cardPrefs], persist, { deep: true })

/* ───────────── Derivados ───────────── */
const collectionMap = computed(() => new Map(collections.value.map((c) => [c.id, c])))

function collectionById(id: string | null | undefined): Collection | null {
  return id ? (collectionMap.value.get(id) ?? null) : null
}

const counts = computed(() => {
  const byCollection: Record<string, number> = {}
  let favorites = 0
  let unsorted = 0
  let broken = 0
  for (const l of links.value) {
    if (l.favorite) favorites++
    if (l.broken) broken++
    if (l.collectionId && collectionMap.value.has(l.collectionId)) {
      byCollection[l.collectionId] = (byCollection[l.collectionId] ?? 0) + 1
    } else {
      unsorted++
    }
  }
  return { all: links.value.length, favorites, unsorted, broken, byCollection }
})

/** Enlaces de la vista seleccionada en el aside (antes de buscar/filtrar) */
const scoped = computed(() =>
  links.value.filter((l) => {
    const n = nav.value
    if (n === 'favorites') return l.favorite
    if (n === 'unsorted') return !l.collectionId || !collectionMap.value.has(l.collectionId)
    if (n === 'broken') return !!l.broken
    if (n.startsWith('col:')) return l.collectionId === n.slice(4)
    return true
  }),
)

const allTags = computed(() => {
  const map = new Map<string, number>()
  for (const l of scoped.value) for (const t of l.tags) map.set(t, (map.get(t) ?? 0) + 1)
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }))
})

const DAY = 86_400_000

const visible = computed(() => {
  const q = normalizeText(search.value)
  const now = Date.now()
  const maxAge = dateRange.value === '7d' ? 7 * DAY : dateRange.value === '30d' ? 30 * DAY : Infinity

  const out = scoped.value.filter((l) => {
    if (onlyFavorites.value && !l.favorite) return false
    if (tagFilter.value.length && !tagFilter.value.some((t) => l.tags.includes(t))) return false
    if (now - l.createdAt > maxAge) return false
    if (q) {
      const hay = normalizeText(
        [
          l.title,
          l.description,
          l.tags.join(' '),
          hostOf(l.url),
          collectionById(l.collectionId)?.name ?? 'sin clasificar',
        ].join(' '),
      )
      if (!q.split(/\s+/).every((word) => hay.includes(word))) return false
    }
    return true
  })

  const byTitle = (a: LinkItem, b: LinkItem) =>
    a.title.localeCompare(b.title, 'es', { sensitivity: 'base' })
  switch (sort.value) {
    case 'oldest':
      return out.sort((a, b) => a.createdAt - b.createdAt)
    case 'az':
      return out.sort(byTitle)
    case 'za':
      return out.sort((a, b) => byTitle(b, a))
    case 'opened':
      return out.sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0) || b.createdAt - a.createdAt)
    default:
      return out.sort((a, b) => b.createdAt - a.createdAt)
  }
})

const activeFilterCount = computed(
  () => (tagFilter.value.length ? 1 : 0) + (onlyFavorites.value ? 1 : 0) + (dateRange.value !== 'any' ? 1 : 0),
)
const hasQuery = computed(() => !!search.value.trim() || activeFilterCount.value > 0)

const heading = computed(() => {
  const n = nav.value
  if (n === 'favorites') return 'Favoritos'
  if (n === 'unsorted') return 'Sin clasificar'
  if (n === 'broken') return 'Desincronizados'
  if (n.startsWith('col:')) return collectionById(n.slice(4))?.name ?? 'Colección'
  return 'Todos los repositorios'
})

const currentCollectionId = computed(() => (nav.value.startsWith('col:') ? nav.value.slice(4) : null))

/* ───────────── Navegación y filtros ───────────── */
function setNav(key: NavKey) {
  if (nav.value === key) return
  nav.value = key
  // Las etiquetas dependen de la vista: se descartan las que ya no existen
  tagFilter.value = tagFilter.value.filter((t) => allTags.value.some((x) => x.tag === t))
  clearSelection()
}

function toggleTag(tag: string) {
  tagFilter.value = tagFilter.value.includes(tag)
    ? tagFilter.value.filter((t) => t !== tag)
    : [...tagFilter.value, tag]
}

function resetFilters() {
  search.value = ''
  tagFilter.value = []
  onlyFavorites.value = false
  dateRange.value = 'any'
}

/* ───────────── Selección ───────────── */
function toggleSelect(id: string) {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((x) => x !== id)
    : [...selected.value, id]
}

function selectAllVisible() {
  selected.value = visible.value.map((l) => l.id)
}

function clearSelection() {
  if (selected.value.length) selected.value = []
}

/* ───────────── Consultas ───────────── */
function getLink(id: string): LinkItem | undefined {
  return links.value.find((l) => l.id === id)
}

function findByUrl(url: string, exceptId?: string): LinkItem | undefined {
  const key = urlKey(url)
  return links.value.find((l) => l.id !== exceptId && urlKey(l.url) === key)
}

/* ───────────── Acciones ───────────── */
function flash(id: string) {
  highlightId.value = id
  clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => (highlightId.value = null), 4200)
}

/** Con { silent: true } no muestra el aviso «guardado»: quien llama muestra el suyo (p. ej. al pegar un enlace). */
function addLink(draft: LinkDraft, opts: { silent?: boolean } = {}): LinkItem {
  const item: LinkItem = {
    ...draft,
    id: draft.id ?? uid(),
    tags: [...draft.tags],
    createdAt: Date.now(),
  }
  links.value = [item, ...links.value]

  // Si la vista actual ocultaría la card nueva, se lleva al usuario a donde está
  resetFilters()
  const col = item.collectionId
  const n = nav.value
  const visibleHere =
    n === 'all' ||
    (n === 'favorites' && item.favorite) ||
    (n === 'unsorted' && !col) ||
    (n.startsWith('col:') && n.slice(4) === col)
  if (!visibleHere) nav.value = col ? (`col:${col}` as NavKey) : 'unsorted'
  flash(item.id)

  if (opts.silent) return item

  const name = collectionById(col)?.name ?? 'Sin clasificar'
  toast.push({
    message: 'Repositorio guardado en',
    highlight: name,
    actionLabel: 'Deshacer',
    onAction: () => {
      links.value = links.value.filter((l) => l.id !== item.id)
    },
  })
  return item
}

/** Quita enlaces sin avisos ni selección (para deshacer un guardado reciente). */
function discardLinks(ids: string[]) {
  const set = new Set(ids)
  links.value = links.value.filter((l) => !set.has(l.id))
}

/** Lleva al usuario a la colección donde está el enlace y lo resalta. */
function revealLink(id: string) {
  const item = links.value.find((l) => l.id === id)
  if (!item) return
  resetFilters()
  nav.value = item.collectionId && collectionMap.value.has(item.collectionId) ? (`col:${item.collectionId}` as NavKey) : 'unsorted'
  flash(id)
}

function updateLink(id: string, draft: LinkDraft) {
  const idx = links.value.findIndex((l) => l.id === id)
  if (idx === -1) return
  const prev = links.value[idx]
  const next: LinkItem = { ...prev, ...draft, id, tags: [...draft.tags], createdAt: prev.createdAt }
  // Si cambió la dirección, el resultado de la última comprobación ya no vale
  if (urlKey(prev.url) !== urlKey(next.url)) {
    delete next.broken
    delete next.checkedAt
  }
  links.value = links.value.map((l, i) => (i === idx ? next : l))
  flash(id)
  toast.push({
    message: 'Cambios guardados',
    actionLabel: 'Deshacer',
    onAction: () => {
      links.value = links.value.map((l) => (l.id === id ? prev : l))
    },
  })
}

/** Guarda el resultado de comprobar un enlace: roto (404) o en orden. */
function applyCheck(id: string, broken: boolean) {
  links.value = links.value.map((l) => {
    if (l.id !== id) return l
    const next: LinkItem = { ...l, checkedAt: Date.now() }
    if (broken) next.broken = true
    else delete next.broken
    return next
  })
}

function toggleFavorite(id: string) {
  links.value = links.value.map((l) => (l.id === id ? { ...l, favorite: !l.favorite } : l))
}

function setFavorite(ids: string[], value: boolean) {
  const set = new Set(ids)
  const prev = new Map(links.value.filter((l) => set.has(l.id)).map((l) => [l.id, l.favorite]))
  links.value = links.value.map((l) => (set.has(l.id) ? { ...l, favorite: value } : l))
  toast.push({
    message: `${plural(ids.length, 'repositorio', 'repositorios')} ${value ? 'añadidos a' : 'quitados de'}`,
    highlight: 'Favoritos',
    actionLabel: 'Deshacer',
    onAction: () => {
      links.value = links.value.map((l) => (prev.has(l.id) ? { ...l, favorite: prev.get(l.id)! } : l))
    },
  })
}

function moveLinks(ids: string[], collectionId: string | null) {
  const set = new Set(ids)
  const prev = new Map(links.value.filter((l) => set.has(l.id)).map((l) => [l.id, l.collectionId]))
  const changed = [...prev.values()].filter((c) => c !== collectionId).length
  if (!changed) return
  links.value = links.value.map((l) => (set.has(l.id) ? { ...l, collectionId } : l))
  toast.push({
    message: `${plural(ids.length, 'repositorio movido', 'repositorios movidos')} a`,
    highlight: collectionById(collectionId)?.name ?? 'Sin clasificar',
    actionLabel: 'Deshacer',
    onAction: () => {
      links.value = links.value.map((l) =>
        prev.has(l.id) ? { ...l, collectionId: prev.get(l.id) ?? null } : l,
      )
    },
  })
  clearSelection()
}

function removeLinks(ids: string[]) {
  const set = new Set(ids)
  const removed = links.value
    .map((link, index) => ({ link, index }))
    .filter((x) => set.has(x.link.id))
  if (!removed.length) return
  links.value = links.value.filter((l) => !set.has(l.id))
  clearSelection()
  toast.push({
    message: `${plural(removed.length, 'repositorio eliminado', 'repositorios eliminados')}`,
    actionLabel: 'Deshacer',
    duration: 7000,
    onAction: () => {
      const list = [...links.value]
      for (const { link, index } of removed) list.splice(Math.min(index, list.length), 0, link)
      links.value = list
    },
  })
}

function addCollection(name: string): Collection | null {
  const clean = name.trim().slice(0, 28)
  if (!clean) return null
  if (collections.value.some((c) => normalizeText(c.name) === normalizeText(clean))) {
    toast.push({ message: 'Ya existe una colección con ese nombre', tone: 'error' })
    return null
  }
  const color = COLLECTION_COLORS[collections.value.length % COLLECTION_COLORS.length]
  const col: Collection = {
    id: 'c-' + uid().slice(0, 8),
    name: clean,
    badge: clean,
    color,
    arts: ['generic'],
  }
  collections.value = [...collections.value, col]
  // No se cambia de vista: la colección nueva aparece en el aside y el usuario sigue donde estaba
  toast.push({ message: 'Colección creada:', highlight: clean })
  return col
}

/**
 * Aplica de una vez un nuevo orden de colecciones y, opcionalmente, nuevos colores (por id).
 * Se puede deshacer desde el aviso.
 */
function applyCollectionLayout(order: string[], colors: Record<string, string> | null) {
  const prev = collections.value
  const byId = new Map(prev.map((c) => [c.id, c]))
  const next: Collection[] = []
  for (const id of order) {
    const c = byId.get(id)
    if (c) next.push(colors?.[id] ? { ...c, color: colors[id] } : c)
    byId.delete(id)
  }
  for (const c of byId.values()) next.push(c) // las que no vinieran en la lista se conservan al final
  collections.value = next
  toast.push({
    message: 'Colecciones organizadas',
    actionLabel: 'Deshacer',
    onAction: () => {
      collections.value = prev
    },
  })
}

/** Cambia el nombre y/o el color de una colección. Devuelve false si el nombre no es válido. */
function updateCollection(id: string, patch: { name?: string; color?: string }): boolean {
  const prev = collectionById(id)
  if (!prev) return false
  const name = patch.name === undefined ? prev.name : patch.name.trim().slice(0, 28)
  if (!name) return false
  if (collections.value.some((c) => c.id !== id && normalizeText(c.name) === normalizeText(name))) return false
  const color = patch.color ?? prev.color
  if (name === prev.name && color === prev.color) return true

  const apply = (next: Pick<Collection, 'name' | 'badge' | 'color'>) => {
    collections.value = collections.value.map((c) => (c.id === id ? { ...c, ...next } : c))
  }
  // La etiqueta de la card sigue al nombre mientras no se haya personalizado
  const badge = prev.badge === prev.name ? name : prev.badge
  apply({ name, badge, color })
  toast.push({
    message: 'Colección actualizada:',
    highlight: name,
    actionLabel: 'Deshacer',
    onAction: () => apply({ name: prev.name, badge: prev.badge, color: prev.color }),
  })
  return true
}

function removeCollection(id: string) {
  const col = collectionById(id)
  if (!col) return
  const index = collections.value.findIndex((c) => c.id === id)
  const affected = links.value.filter((l) => l.collectionId === id).map((l) => l.id)
  collections.value = collections.value.filter((c) => c.id !== id)
  links.value = links.value.map((l) => (l.collectionId === id ? { ...l, collectionId: null } : l))
  if (nav.value === `col:${id}`) nav.value = 'all'
  toast.push({
    message: 'Colección eliminada:',
    highlight: col.name,
    actionLabel: 'Deshacer',
    duration: 7000,
    onAction: () => {
      const list = [...collections.value]
      list.splice(Math.min(index, list.length), 0, col)
      collections.value = list
      const set = new Set(affected)
      links.value = links.value.map((l) => (set.has(l.id) ? { ...l, collectionId: id } : l))
    },
  })
}

/** Mueve una colección a la posición `to` (índice final dentro de la lista ya sin ella). */
function reorderCollection(id: string, to: number) {
  const list = [...collections.value]
  const from = list.findIndex((c) => c.id === id)
  if (from < 0) return
  const [item] = list.splice(from, 1)
  list.splice(Math.max(0, Math.min(to, list.length)), 0, item)
  collections.value = list
}

async function openLink(link: LinkItem) {
  const ok = await openInApp(link.url, link.title)
  if (ok) {
    links.value = links.value.map((l) => (l.id === link.id ? { ...l, openedAt: Date.now() } : l))
  }
}

export function useLibrary() {
  return {
    // estado
    links,
    collections,
    sort,
    view,
    cardPrefs,
    nav,
    search,
    tagFilter,
    onlyFavorites,
    dateRange,
    selected,
    highlightId,
    // derivados
    collectionMap,
    counts,
    visible,
    allTags,
    activeFilterCount,
    hasQuery,
    heading,
    currentCollectionId,
    // consultas
    collectionById,
    getLink,
    findByUrl,
    // acciones
    setNav,
    toggleTag,
    resetFilters,
    toggleSelect,
    selectAllVisible,
    clearSelection,
    addLink,
    discardLinks,
    revealLink,
    updateLink,
    applyCheck,
    toggleFavorite,
    setFavorite,
    moveLinks,
    removeLinks,
    addCollection,
    updateCollection,
    removeCollection,
    reorderCollection,
    applyCollectionLayout,
    openLink,
  }
}

/* Estado a nivel de módulo: si este archivo cambia en desarrollo, se recarga la ventana entera para no quedarse con dos copias del estado (unas tarjetas leerían una y otras otra). */
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())
