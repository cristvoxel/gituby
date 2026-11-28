<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import SourceIcon from './SourceIcon.vue'
import Dropdown from './Dropdown.vue'
import Switch from './Switch.vue'
import AnimatedNumber from './AnimatedNumber.vue'
import GithubRepoRow from './GithubRepoRow.vue'
import { useLibrary } from '@/stores/library'
import { closeGithub, githubModalOpen } from '@/stores/ui'
import { saveRepos, saving } from '@/composables/useSaveRepos'
import { GhError, avatarSrc, getUser, searchRepos, searchUsers, userRepos, type GhRepo, type GhUser } from '@/lib/github'
import { parseRepo } from '@/lib/repo'
import { UNSORTED_COLOR } from '@/lib/art'
import { debounce, isMac, normalizeText } from '@/lib/utils'

const MAX_SELECT = 30
const EXAMPLES = ['blender addon', 'language:rust cli', '@vuejs']
const MODES = [
  { key: 'repos' as const, label: 'Repositorios', icon: 'book' },
  { key: 'users' as const, label: 'Usuarios', icon: 'users' },
]

const lib = useLibrary()

/* ───────── Estado ───────── */
const query = ref('')
const mode = ref<'repos' | 'users'>('repos')
const view = ref<'search' | 'user'>('search')

const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
const error = ref<GhError | null>(null)
const repos = ref<GhRepo[]>([])
const users = ref<GhUser[]>([])
const total = ref(0)
const page = ref(1)
const hasMore = ref(false)
const loadingMore = ref(false)
/** Desde que se teclea hasta que llega la respuesta (para el indicador del buscador) */
const searching = ref(false)

const profile = ref<GhUser | null>(null)
const profileRepos = ref<GhRepo[]>([])
const profilePage = ref(1)
const profileMore = ref(false)
const profileStatus = ref<'loading' | 'ready' | 'error'>('loading')
const profileError = ref<GhError | null>(null)
const filter = ref('')
const hideForks = ref(false)

const selected = ref(new Map<string, GhRepo>())
const limitHit = ref(false)
const collectionId = ref<string | null>(null)

const inputEl = ref<HTMLInputElement | null>(null)
const listEl = ref<HTMLElement | null>(null)

const collection = computed(() => lib.collectionById(collectionId.value))
const keyOf = (r: GhRepo) => r.fullName.toLowerCase()
const isSaved = (r: GhRepo) => !!lib.findByUrl(r.url)

/* ───────── Texto del buscador (en la vista de usuario filtra lo ya cargado) ───────── */
const inputValue = computed({
  get: () => (view.value === 'user' ? filter.value : query.value),
  set: (v: string) => {
    if (view.value === 'user') filter.value = v
    else query.value = v
  },
})

/* ───────── Búsqueda ───────── */
let ctrl: AbortController | null = null

async function search(p: number) {
  const q = query.value.trim()
  if (q.length < 2) return
  ctrl?.abort()
  const mine = (ctrl = new AbortController())
  if (p === 1) status.value = 'loading'
  else loadingMore.value = true
  try {
    if (mode.value === 'repos') {
      const r = await searchRepos(q, p, mine.signal)
      repos.value = p === 1 ? r.items : [...repos.value, ...r.items]
      total.value = r.total
      hasMore.value = r.hasMore
    } else {
      const r = await searchUsers(q, mine.signal)
      users.value = r.items
      total.value = r.total
      hasMore.value = false
    }
    page.value = p
    error.value = null
    status.value = 'ready'
    if (p === 1) await nextTick(() => listEl.value?.scrollTo({ top: 0 }))
  } catch (e) {
    if (mine.signal.aborted) return
    error.value = e instanceof GhError ? e : new GhError('http')
    status.value = 'error'
  } finally {
    if (ctrl === mine) {
      loadingMore.value = false
      searching.value = false
    }
  }
}

const runDebounced = debounce(() => void search(1), 600)
/** Al teclear «@» el modo cambia solo; la búsqueda la lanza el cambio de texto, no el de modo */
let skipModeSearch = false

function reset() {
  ctrl?.abort()
  uctrl?.abort()
  query.value = ''
  mode.value = 'repos'
  view.value = 'search'
  status.value = 'idle'
  error.value = null
  repos.value = []
  users.value = []
  total.value = 0
  hasMore.value = false
  searching.value = false
  profile.value = null
  profileRepos.value = []
  filter.value = ''
  hideForks.value = false
  selected.value = new Map()
  limitHit.value = false
}

watch(query, (v) => {
  // «@usuario» salta directamente a la búsqueda de usuarios
  if (v.startsWith('@')) {
    if (mode.value !== 'users') skipModeSearch = true
    mode.value = 'users'
    query.value = v.slice(1)
    return
  }
  if (view.value !== 'search') return
  if (v.trim().length < 2) {
    ctrl?.abort()
    searching.value = false
    status.value = 'idle'
    return
  }
  searching.value = true
  runDebounced()
})

watch(mode, () => {
  if (view.value !== 'search') return
  repos.value = []
  users.value = []
  total.value = 0
  hasMore.value = false
  if (skipModeSearch) {
    skipModeSearch = false
    return
  }
  if (query.value.trim().length >= 2) {
    searching.value = true
    void search(1)
  } else status.value = 'idle'
})

/* ───────── Vista de usuario ───────── */
let uctrl: AbortController | null = null

async function openUser(login: string, preset?: GhUser) {
  ctrl?.abort()
  uctrl?.abort()
  searching.value = false
  view.value = 'user'
  filter.value = ''
  profile.value = preset ?? { login, avatar: `https://github.com/${login}.png`, type: 'User' }
  profileRepos.value = []
  profilePage.value = 1
  profileMore.value = false
  profileStatus.value = 'loading'
  profileError.value = null
  const mine = (uctrl = new AbortController())
  try {
    const [u, r] = await Promise.all([getUser(login, mine.signal), userRepos(login, 1, mine.signal)])
    profile.value = u
    profileRepos.value = r.items
    profileMore.value = r.hasMore
    profileStatus.value = 'ready'
    await nextTick(() => listEl.value?.scrollTo({ top: 0 }))
  } catch (e) {
    if (mine.signal.aborted) return
    profileError.value = e instanceof GhError ? e : new GhError('http')
    profileStatus.value = 'error'
  }
}

async function loadMoreProfile() {
  if (!profile.value || loadingMore.value) return
  loadingMore.value = true
  try {
    const next = profilePage.value + 1
    const r = await userRepos(profile.value.login, next, uctrl?.signal)
    profileRepos.value = [...profileRepos.value, ...r.items]
    profilePage.value = next
    profileMore.value = r.hasMore
  } catch (e) {
    if (!uctrl?.signal.aborted) {
      profileError.value = e instanceof GhError ? e : new GhError('http')
      profileStatus.value = 'error'
    }
  } finally {
    loadingMore.value = false
  }
}

function backToSearch() {
  uctrl?.abort()
  view.value = 'search'
  filter.value = ''
  nextTick(() => inputEl.value?.focus())
}

function retry() {
  if (view.value === 'user') {
    if (profile.value) void openUser(profile.value.login, profile.value)
  } else {
    searching.value = true
    void search(1)
  }
}

/* ───────── Lista visible y selección ───────── */
const shownRepos = computed<GhRepo[]>(() => {
  if (view.value !== 'user') return repos.value
  const f = normalizeText(filter.value.trim())
  return profileRepos.value.filter(
    (r) => (!hideForks.value || !r.fork) && (!f || normalizeText(`${r.name} ${r.description}`).includes(f)),
  )
})
const selectable = computed(() => shownRepos.value.filter((r) => !isSaved(r)))
const allSelected = computed(() => selectable.value.length > 0 && selectable.value.every((r) => selected.value.has(keyOf(r))))

let limitTimer: ReturnType<typeof setTimeout> | undefined
function flashLimit() {
  limitHit.value = true
  clearTimeout(limitTimer)
  limitTimer = setTimeout(() => (limitHit.value = false), 2200)
}

function toggle(r: GhRepo) {
  if (isSaved(r)) return
  const next = new Map(selected.value)
  const k = keyOf(r)
  if (next.has(k)) next.delete(k)
  else if (next.size >= MAX_SELECT) return flashLimit()
  else next.set(k, r)
  selected.value = next
}

function toggleAll() {
  const next = new Map(selected.value)
  if (allSelected.value) selectable.value.forEach((r) => next.delete(keyOf(r)))
  else {
    for (const r of selectable.value) {
      if (next.size >= MAX_SELECT) {
        flashLimit()
        break
      }
      next.set(keyOf(r), r)
    }
  }
  selected.value = next
}

function clearSelection() {
  selected.value = new Map()
}

const selectedList = computed(() => [...selected.value.values()])

function add() {
  if (!selectedList.value.length || saving.value) return
  const inputs = selectedList.value.flatMap((r) => {
    const repo = parseRepo(r.url)
    return repo ? [{ repo, description: r.description, known: true }] : []
  })
  const target = collectionId.value
  closeGithub()
  void saveRepos(inputs, { collectionId: target })
}

/* ───────── Mensajes ───────── */
const looksLikeUser = computed(() => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(query.value.trim()))

const errorInfo = computed(() => {
  const e = view.value === 'user' ? profileError.value : error.value
  switch (e?.kind) {
    case 'rate': {
      const resetAt = e?.resetAt
      const secs = resetAt ? Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)) : 60
      const wait = secs > 90 ? `${Math.ceil(secs / 60)} min` : `${secs} s`
      return {
        title: 'GitHub pidió un respiro',
        text: `Sin iniciar sesión permite pocas consultas por minuto. Vuelve a intentarlo en unos ${wait}.`,
      }
    }
    case 'notfound':
      return { title: 'No se encontró ese usuario', text: 'Revisa que el nombre esté bien escrito.' }
    case 'invalid':
      return { title: 'Esa búsqueda no es válida', text: 'Prueba con otras palabras o quita algún filtro.' }
    case 'network':
      return { title: 'No se pudo conectar con GitHub', text: 'Revisa tu conexión a internet e inténtalo de nuevo.' }
    default:
      return { title: 'GitHub no respondió como se esperaba', text: 'Inténtalo de nuevo en un momento.' }
  }
})

function tryExample(text: string) {
  query.value = text
  nextTick(() => inputEl.value?.focus())
}

/* ───────── Teclado ───────── */
function rows(): HTMLElement[] {
  return Array.from(listEl.value?.querySelectorAll<HTMLElement>('[data-row]:not([aria-disabled="true"])') ?? [])
}
function onInputKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    rows()[0]?.focus()
  }
}
function onListKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  const list = rows()
  const i = list.indexOf(document.activeElement as HTMLElement)
  if (i === -1) return
  e.preventDefault()
  if (e.key === 'ArrowDown') list[Math.min(list.length - 1, i + 1)]?.focus()
  else if (i === 0) inputEl.value?.focus()
  else list[i - 1]?.focus()
}
function onKey(e: KeyboardEvent) {
  if (!githubModalOpen.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    if (view.value === 'user') backToSearch()
    else closeGithub()
  } else if (e.key === 'Enter' && (isMac ? e.metaKey : e.ctrlKey)) {
    e.preventDefault()
    add()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  ctrl?.abort()
  uctrl?.abort()
  clearTimeout(limitTimer)
})

watch(githubModalOpen, async (open) => {
  if (!open) return
  reset()
  // Destino por defecto: la colección que se está viendo, igual que al pegar un enlace
  collectionId.value = lib.collectionById(lib.currentCollectionId.value)?.id ?? null
  await nextTick()
  setTimeout(() => inputEl.value?.focus(), 150)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="githubModalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6 backdrop-blur-[6px]"
        @mousedown.self="closeGithub"
      >
        <div
          class="modal-panel flex h-[700px] max-h-full w-full max-w-[780px] flex-col overflow-hidden rounded-[28px] bg-card shadow-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Buscar en GitHub"
        >
          <!-- Cabecera -->
          <header class="flex items-center gap-4 px-7 pb-5 pt-6">
            <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
              <SourceIcon :size="22" :stroke="2" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="text-[22px] font-bold leading-tight tracking-tight">Buscar en GitHub</h2>
              <p class="text-[14.5px] text-gray-500">Encuentra repositorios o explora los de un usuario y guárdalos de una vez.</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              class="focus-ring grid size-10 place-items-center rounded-xl border border-line text-gray-500 transition-all duration-300 ease-spring hover:rotate-90 hover:bg-surface hover:text-fg active:scale-90"
              @click="closeGithub"
            >
              <Icon name="x" :size="18" />
            </button>
          </header>

          <!-- Buscador + dónde guardar -->
          <div class="flex items-center gap-3 border-t border-line px-7 pb-3 pt-5">
            <label
              class="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border border-line bg-card px-3.5 transition-all duration-300 ease-out-expo hover:border-gray-300 focus-within:border-indigo-500 focus-within:shadow-[0_0_0_4px_rgb(99_102_241/0.14)]"
            >
              <Icon name="search" :size="18" class="text-gray-400" />
              <input
                ref="inputEl"
                v-model="inputValue"
                type="text"
                spellcheck="false"
                autocomplete="off"
                :placeholder="view === 'user' ? `Filtrar los repositorios de @${profile?.login ?? ''}` : 'Busca un repositorio, o escribe @usuario'"
                class="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-gray-400"
                @keydown="onInputKey"
              />
              <Icon v-if="searching || (view === 'user' && profileStatus === 'loading')" name="loader" :size="17" :stroke="2.2" class="animate-spin-fast text-indigo-500" />
              <button
                v-else-if="inputValue"
                type="button"
                aria-label="Borrar"
                class="grid size-6 place-items-center rounded-full text-gray-400 transition-colors hover:bg-surface hover:text-fg"
                @click="((inputValue = ''), inputEl?.focus())"
              >
                <Icon name="x" :size="14" :stroke="2.2" />
              </button>
            </label>

            <Dropdown align="right" panel-class="w-64 max-h-60 overflow-y-auto">
              <template #trigger="{ toggle: toggleMenu, open }">
                <button
                  type="button"
                  class="focus-ring flex h-12 w-[15rem] items-center gap-3 rounded-xl border bg-card px-3.5 text-[15px] transition-all duration-300"
                  :class="open ? 'border-indigo-500 shadow-[0_0_0_4px_rgb(99_102_241/0.14)]' : 'border-line hover:border-gray-300'"
                  :title="'Colección donde se guardarán'"
                  @click="toggleMenu"
                >
                  <span class="size-2.5 shrink-0 rounded-[3px] transition-colors duration-300" :style="{ background: collection?.color ?? UNSORTED_COLOR }" />
                  <span class="min-w-0 flex-1 truncate text-left">
                    <span class="text-gray-400">En </span>{{ collection?.name ?? 'Sin clasificar' }}
                  </span>
                  <Icon name="chevron-down" :size="17" class="text-gray-400 transition-transform duration-300 ease-spring" :class="open ? 'rotate-180' : ''" />
                </button>
              </template>
              <template #default="{ close }">
                <p class="px-3 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Guardar en</p>
                <button
                  v-for="c in [...lib.collections.value, null]"
                  :key="c?.id ?? 'none'"
                  type="button"
                  class="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors hover:bg-surface"
                  :class="collectionId === (c?.id ?? null) ? 'font-medium text-indigo-600' : 'text-gray-700'"
                  @click="((collectionId = c?.id ?? null), close())"
                >
                  <span class="size-2.5 rounded-[3px]" :style="{ background: c?.color ?? UNSORTED_COLOR }" />
                  <span class="flex-1 truncate text-left">{{ c?.name ?? 'Sin clasificar' }}</span>
                  <Icon v-if="collectionId === (c?.id ?? null)" name="check" :size="15" :stroke="2.4" class="animate-pop" />
                </button>
              </template>
            </Dropdown>
          </div>

          <!-- Subbarra: tipo de búsqueda, o el usuario que se está explorando -->
          <div class="px-7 pb-4">
            <Transition name="fade-swap" mode="out-in">
              <div v-if="view === 'search'" key="seg" class="flex items-center justify-between gap-4">
                <div class="relative grid h-10 w-[19rem] grid-cols-2 rounded-xl bg-surface p-1">
                  <span
                    class="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-card shadow-card transition-transform duration-500 ease-spring"
                    :style="{ transform: mode === 'users' ? 'translateX(100%)' : 'none' }"
                  />
                  <button
                    v-for="m in MODES"
                    :key="m.key"
                    type="button"
                    class="focus-ring relative flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors duration-300"
                    :class="mode === m.key ? 'text-fg' : 'text-gray-500 hover:text-fg'"
                    @click="mode = m.key"
                  >
                    <Icon :name="m.icon" :size="15" :stroke="2" />
                    {{ m.label }}
                  </button>
                </div>
                <Transition name="fade">
                  <p v-if="status === 'ready' && total" class="text-[13px] tabular-nums text-gray-400">
                    {{ total.toLocaleString('es') }} {{ mode === 'repos' ? 'repositorios' : 'usuarios' }}
                  </p>
                </Transition>
              </div>

              <div v-else key="user" class="flex items-center gap-3">
                <button
                  type="button"
                  class="focus-ring group flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line pl-2.5 pr-3.5 text-sm font-medium transition-all duration-300 hover:bg-surface active:scale-95"
                  @click="backToSearch"
                >
                  <Icon name="arrow-left" :size="16" :stroke="2" class="transition-transform duration-300 ease-spring group-hover:-translate-x-0.5" />
                  Volver
                </button>
                <img
                  v-if="profile"
                  :src="avatarSrc(profile.avatar)"
                  alt=""
                  draggable="false"
                  class="size-10 shrink-0 bg-surface object-cover ring-1 ring-black/5"
                  :class="profile.type === 'Organization' ? 'rounded-xl' : 'rounded-full'"
                />
                <div class="min-w-0 flex-1">
                  <p class="truncate text-[15px] font-semibold leading-tight">
                    {{ profile?.name || profile?.login }}
                    <span class="font-normal text-gray-400">@{{ profile?.login }}</span>
                  </p>
                  <p class="truncate text-[13px] text-gray-500">
                    {{ profile?.bio || (profile?.repos != null ? `${profile.repos} repositorios públicos` : 'Repositorios públicos') }}
                  </p>
                </div>
                <label class="flex shrink-0 items-center gap-2 text-[13px] text-gray-600">
                  Sin forks
                  <Switch v-model="hideForks" />
                </label>
                <button
                  type="button"
                  :disabled="!selectable.length"
                  class="focus-ring h-10 shrink-0 rounded-xl border border-line px-3.5 text-sm font-medium transition-all duration-300 hover:bg-surface active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                  @click="toggleAll"
                >
                  {{ allSelected ? 'Quitar todos' : `Seleccionar todos${selectable.length ? ` (${Math.min(selectable.length, MAX_SELECT)})` : ''}` }}
                </button>
              </div>
            </Transition>
          </div>

          <!-- Resultados -->
          <div ref="listEl" class="min-h-0 flex-1 overflow-y-auto border-t border-line bg-surface/50 px-7 py-4" @keydown="onListKey">
            <!-- Error -->
            <div
              v-if="(view === 'search' && status === 'error') || (view === 'user' && profileStatus === 'error')"
              class="grid h-full place-items-center text-center"
            >
              <div class="max-w-[380px] animate-fade-up">
                <span class="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-500">
                  <Icon name="alert" :size="26" :stroke="1.9" />
                </span>
                <h3 class="mt-4 text-[17px] font-semibold">{{ errorInfo.title }}</h3>
                <p class="mt-1.5 text-[14px] text-gray-500">{{ errorInfo.text }}</p>
                <button
                  type="button"
                  class="focus-ring mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium transition-all duration-300 hover:bg-card active:scale-95"
                  @click="retry"
                >
                  <Icon name="reset" :size="15" :stroke="2" /> Reintentar
                </button>
              </div>
            </div>

            <!-- Cargando -->
            <div
              v-else-if="(view === 'search' && status === 'loading') || (view === 'user' && profileStatus === 'loading')"
              class="space-y-2"
              aria-busy="true"
            >
              <div v-for="n in 5" :key="n" class="flex items-start gap-3.5 rounded-2xl border border-line bg-card p-3.5">
                <span class="skeleton mt-1 size-[22px] shrink-0 rounded-md" />
                <span class="skeleton size-10 shrink-0 rounded-xl" />
                <div class="min-w-0 flex-1 space-y-2 pt-0.5">
                  <span class="skeleton block h-3.5 rounded-full" :style="{ width: 38 + ((n * 13) % 30) + '%' }" />
                  <span class="skeleton block h-3 w-4/5 rounded-full" />
                  <span class="skeleton block h-3 w-1/4 rounded-full" />
                </div>
              </div>
            </div>

            <!-- Búsqueda: aún sin nada escrito -->
            <div v-else-if="view === 'search' && status === 'idle'" class="grid h-full place-items-center text-center">
              <div class="max-w-[460px] animate-fade-up">
                <span class="mx-auto grid size-16 place-items-center rounded-3xl bg-indigo-50 text-indigo-600">
                  <SourceIcon :size="30" :stroke="1.7" />
                </span>
                <template v-if="query.trim().length === 1">
                  <h3 class="mt-5 text-lg font-semibold">Sigue escribiendo…</h3>
                  <p class="mt-1.5 text-[14.5px] text-gray-500">Hacen falta al menos 2 caracteres para buscar.</p>
                </template>
                <template v-else>
                  <h3 class="mt-5 text-lg font-semibold">Busca repositorios o usuarios</h3>
                  <p class="mt-1.5 text-[14.5px] leading-relaxed text-gray-500">
                    Escribe un nombre, un tema o un lenguaje. Para ver todo lo que ha publicado alguien, escribe
                    <b class="font-semibold text-fg">@usuario</b> o cambia a «Usuarios».
                  </p>
                  <div class="mt-5 flex flex-wrap justify-center gap-2">
                    <button
                      v-for="ex in EXAMPLES"
                      :key="ex"
                      type="button"
                      class="focus-ring rounded-full border border-line bg-card px-3.5 py-1.5 text-[13px] font-medium text-gray-600 transition-all duration-300 ease-spring hover:-translate-y-0.5 hover:border-indigo-200 hover:text-indigo-600 active:scale-95"
                      @click="tryExample(ex)"
                    >
                      {{ ex }}
                    </button>
                  </div>
                  <p class="mt-4 text-xs text-gray-400">
                    Admite filtros de GitHub como <code class="rounded bg-card px-1">language:python</code> o
                    <code class="rounded bg-card px-1">stars:&gt;100</code>.
                  </p>
                </template>
              </div>
            </div>

            <!-- Búsqueda: usuarios -->
            <template v-else-if="view === 'search' && mode === 'users'">
              <div v-if="users.length" class="space-y-2">
                <button
                  v-for="(u, i) in users"
                  :key="u.login"
                  type="button"
                  data-row
                  class="focus-ring group flex w-full animate-fade-up items-center gap-3.5 rounded-2xl border border-line bg-card p-3.5 text-left transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-card active:scale-[0.99]"
                  :style="{ animationDelay: `${Math.min(i, 12) * 28}ms` }"
                  @click="openUser(u.login, u)"
                >
                  <img
                    :src="avatarSrc(u.avatar)"
                    alt=""
                    loading="lazy"
                    draggable="false"
                    class="size-11 shrink-0 bg-surface object-cover ring-1 ring-black/5"
                    :class="u.type === 'Organization' ? 'rounded-xl' : 'rounded-full'"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-[15px] font-semibold">@{{ u.login }}</p>
                    <p class="text-[13px] text-gray-500">{{ u.type === 'Organization' ? 'Organización' : 'Usuario' }}</p>
                  </div>
                  <span class="flex items-center gap-1 text-[13px] font-medium text-gray-400 transition-colors group-hover:text-indigo-600">
                    Ver repositorios
                    <Icon name="chevron-right" :size="16" :stroke="2" class="transition-transform duration-300 ease-spring group-hover:translate-x-1" />
                  </span>
                </button>
              </div>
              <div v-else class="grid h-full place-items-center text-center">
                <div class="max-w-[380px] animate-fade-up">
                  <span class="mx-auto grid size-14 place-items-center rounded-2xl bg-surface text-gray-400">
                    <Icon name="users" :size="26" :stroke="1.7" />
                  </span>
                  <h3 class="mt-4 text-[17px] font-semibold">Ningún usuario coincide</h3>
                  <p class="mt-1.5 text-[14px] text-gray-500">No hay nombres de usuario que contengan «{{ query.trim() }}».</p>
                </div>
              </div>
            </template>

            <!-- Búsqueda: repositorios (y vista de usuario) -->
            <template v-else>
              <!-- ¿Era un usuario? -->
              <button
                v-if="view === 'search' && looksLikeUser"
                type="button"
                class="focus-ring group mb-3 flex w-full animate-fade-up items-center gap-3 rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/60 px-4 py-3 text-left text-[14px] transition-all duration-300 hover:border-indigo-300 hover:bg-indigo-50"
                @click="openUser(query.trim())"
              >
                <Icon name="users" :size="17" :stroke="2" class="text-indigo-500" />
                <span class="flex-1 text-gray-600">¿Buscas al usuario <b class="font-semibold text-indigo-700">@{{ query.trim() }}</b>? Ver todos sus repositorios</span>
                <Icon name="chevron-right" :size="16" :stroke="2" class="text-indigo-400 transition-transform duration-300 ease-spring group-hover:translate-x-1" />
              </button>

              <div v-if="shownRepos.length" class="space-y-2">
                <GithubRepoRow
                  v-for="(r, i) in shownRepos"
                  :key="r.id"
                  :repo="r"
                  :index="i"
                  :selected="selected.has(keyOf(r))"
                  :saved="isSaved(r)"
                  @toggle="toggle(r)"
                />
              </div>
              <div v-else class="grid min-h-[260px] place-items-center text-center">
                <div class="max-w-[380px] animate-fade-up">
                  <span class="mx-auto grid size-14 place-items-center rounded-2xl bg-surface text-gray-400">
                    <Icon :name="view === 'user' ? 'folder' : 'search'" :size="26" :stroke="1.7" />
                  </span>
                  <h3 class="mt-4 text-[17px] font-semibold">
                    {{ view === 'user' && !profileRepos.length ? 'Sin repositorios públicos' : 'Sin resultados' }}
                  </h3>
                  <p class="mt-1.5 text-[14px] text-gray-500">
                    {{
                      view === 'user'
                        ? profileRepos.length
                          ? 'Ningún repositorio coincide con ese filtro.'
                          : 'Este usuario no tiene repositorios públicos.'
                        : `No encontramos repositorios para «${query.trim()}». Prueba con otras palabras.`
                    }}
                  </p>
                </div>
              </div>

              <div v-if="view === 'search' ? hasMore : profileMore" class="flex justify-center pb-1 pt-4">
                <button
                  type="button"
                  :disabled="loadingMore"
                  class="focus-ring inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-card px-5 text-sm font-medium transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card active:scale-95 disabled:opacity-60"
                  @click="view === 'search' ? search(page + 1) : loadMoreProfile()"
                >
                  <Icon v-if="loadingMore" name="loader" :size="15" :stroke="2.2" class="animate-spin-fast" />
                  {{ loadingMore ? 'Cargando…' : 'Cargar más' }}
                </button>
              </div>
            </template>
          </div>

          <!-- Pie: selección y acción -->
          <footer class="flex items-center gap-4 border-t border-line px-7 py-4">
            <div class="flex min-w-0 flex-1 items-center gap-3">
              <template v-if="selectedList.length">
                <div class="flex shrink-0 -space-x-2">
                  <img
                    v-for="r in selectedList.slice(-4)"
                    :key="r.id"
                    :src="avatarSrc(r.avatar, 64)"
                    alt=""
                    draggable="false"
                    class="size-7 animate-pop rounded-lg bg-surface object-cover ring-2 ring-card"
                  />
                </div>
                <p class="truncate text-sm">
                  <b class="font-semibold tabular-nums"><AnimatedNumber :value="selectedList.length" /></b>
                  {{ selectedList.length === 1 ? 'seleccionado' : 'seleccionados' }}
                  <button type="button" class="ml-1.5 text-gray-400 underline-offset-2 transition-colors hover:text-fg hover:underline" @click="clearSelection">
                    Limpiar
                  </button>
                </p>
                <Transition name="fade">
                  <span v-if="limitHit" class="shrink-0 text-xs font-medium text-amber-600">Máximo {{ MAX_SELECT }} por vez</span>
                </Transition>
              </template>
              <p v-else class="truncate text-sm text-gray-400">Marca uno o varios repositorios para añadirlos.</p>
            </div>

            <button
              type="button"
              class="focus-ring h-11 shrink-0 rounded-xl border border-line px-5 text-[14.5px] font-medium transition-all duration-300 hover:bg-surface active:scale-95"
              @click="closeGithub"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="!selectedList.length || saving"
              :title="saving ? 'Espera a que termine la carga actual' : undefined"
              class="focus-ring group flex h-11 shrink-0 items-center gap-2.5 rounded-xl bg-indigo-600 pl-4 pr-3 text-[14.5px] font-medium text-white shadow-[0_8px_20px_-6px_rgb(79_70_229/0.6)] transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-indigo-500 hover:shadow-[0_14px_26px_-8px_rgb(79_70_229/0.65)] active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
              @click="add"
            >
              <Icon name="plus" :size="17" :stroke="2.4" class="transition-transform duration-500 ease-spring group-hover:rotate-90" />
              {{ selectedList.length > 1 ? `Añadir ${selectedList.length} repositorios` : 'Añadir repositorio' }}
              <kbd class="rounded-md bg-white/20 px-1.5 py-0.5 font-sans text-xs">{{ isMac ? '⌘ ↵' : 'Ctrl ↵' }}</kbd>
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
