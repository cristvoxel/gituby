<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { ArtKind, CoverMode, LinkDraft, LinkItem } from '@/types'
import Icon from './Icon.vue'
import Dropdown from './Dropdown.vue'
import Switch from './Switch.vue'
import CoverArt from './CoverArt.vue'
import LinkCard from './LinkCard.vue'
import { useLibrary } from '@/stores/library'
import { closeModal, editingId, modalOpen } from '@/stores/ui'
import { fetchLinkMeta, normalizeUrl, titleFromUrl, type LinkMeta } from '@/lib/meta'
import { ART_OPTIONS, artFor, defaultArt, UNSORTED_COLOR } from '@/lib/art'
import { fileToCover } from '@/lib/image'
import { hash, isMac, listEs, uid } from '@/lib/utils'

const lib = useLibrary()

const MAX_DESC = 200
const MAX_TAGS = 8

/* ───────────── Formulario ───────────── */
const form = reactive({
  url: '',
  title: '',
  description: '',
  coverMode: 'repo' as CoverMode,
  art: 'generic' as ArtKind,
  repoImage: '',
  customImage: '',
  collectionId: null as string | null,
  tags: [] as string[],
  favorite: false,
})
const touched = reactive({ title: false, description: false, cover: false })
const draftId = ref(uid())
const tagDraft = ref('')
const editing = computed(() => (editingId.value ? lib.getLink(editingId.value) : undefined))

const urlEl = ref<HTMLInputElement | null>(null)
const titleEl = ref<HTMLInputElement | null>(null)
const tagEl = ref<HTMLInputElement | null>(null)
const fileEl = ref<HTMLInputElement | null>(null)

const shake = reactive({ url: false, title: false })
function bump(key: 'url' | 'title') {
  shake[key] = false
  requestAnimationFrame(() => {
    shake[key] = true
    setTimeout(() => (shake[key] = false), 500)
  })
}

/* ───────────── Lectura automática del enlace ───────────── */
type Status = 'idle' | 'loading' | 'ok' | 'failed' | 'invalid'
const status = ref<Status>('idle')
const foundLabels = ref<string[]>([])
let lastUrl = ''
let timer: ReturnType<typeof setTimeout> | undefined
let ctrl: AbortController | undefined

function applyMeta(meta: LinkMeta, url: string) {
  if (!touched.title) form.title = meta.title || titleFromUrl(url)
  if (!touched.description && meta.description) form.description = meta.description
  form.repoImage = meta.image
  if (!touched.cover) form.coverMode = meta.image ? 'repo' : 'auto'

  const found: string[] = []
  if (meta.found.title) found.push('título')
  if (meta.found.description) found.push('descripción')
  if (meta.found.image) found.push('imagen')
  foundLabels.value = found
  status.value = found.length ? 'ok' : 'failed'
}

async function run(url: string) {
  const mine = new AbortController()
  ctrl = mine
  try {
    const meta = await fetchLinkMeta(url, mine.signal)
    if (mine.signal.aborted) return
    lastUrl = url
    applyMeta(meta, url)
  } catch {
    if (mine.signal.aborted) return
    lastUrl = url
    if (!touched.title) form.title = titleFromUrl(url)
    form.repoImage = ''
    if (!touched.cover) form.coverMode = 'auto'
    status.value = 'failed'
  }
}

function onUrlInput(value: string) {
  clearTimeout(timer)
  ctrl?.abort()
  const raw = value.trim()
  if (!raw) {
    status.value = 'idle'
    lastUrl = ''
    return
  }
  const url = normalizeUrl(raw)
  if (!url) {
    status.value = raw.length > 3 ? 'invalid' : 'idle'
    return
  }
  if (url === lastUrl) {
    status.value = foundLabels.value.length ? 'ok' : editingId.value ? 'idle' : 'failed'
    return
  }
  status.value = 'loading'
  timer = setTimeout(() => run(url), 550)
}
watch(
  () => form.url,
  (v) => modalOpen.value && onUrlInput(v),
)

const duplicate = computed(() => {
  const url = normalizeUrl(form.url)
  return url ? lib.findByUrl(url, editingId.value ?? undefined) : undefined
})

const banner = computed(() => {
  if (status.value === 'loading')
    return { key: 'loading', tone: 'info', icon: 'loader', spin: true, text: 'Leyendo el enlace…' }
  if (status.value === 'invalid')
    return { key: 'invalid', tone: 'error', icon: 'alert', spin: false, text: 'Escribe un enlace válido, por ejemplo github.com/usuario/repo.' }
  if (duplicate.value)
    return { key: 'dup', tone: 'warn', icon: 'alert', spin: false, text: `Ya guardaste este enlace como «${duplicate.value.title}».` }
  if (status.value === 'ok')
    return { key: 'ok', tone: 'ok', icon: 'check', spin: false, text: `Datos obtenidos del enlace: ${listEs(foundLabels.value)}. Puedes editarlos antes de guardar.` }
  if (status.value === 'failed')
    return { key: 'failed', tone: 'warn', icon: 'alert', spin: false, text: 'No pudimos leer ese enlace. Completa los datos a mano.' }
  return null
})
const TONES: Record<string, string> = {
  info: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warn: 'border-amber-200 bg-amber-50 text-amber-900',
  error: 'border-rose-200 bg-rose-50 text-rose-800',
}
const ICON_TONES: Record<string, string> = {
  info: 'bg-indigo-500',
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  error: 'bg-rose-500',
}

/* ───────────── Portada ───────────── */
const collection = computed(() => lib.collectionById(form.collectionId))
const artLabel = computed(() => ART_OPTIONS.find((a) => a.kind === form.art)?.label ?? '')
const illustrationOpen = computed(() => form.coverMode === 'auto')
const repoHint = computed(() => {
  if (form.repoImage) return 'Detectada en el enlace'
  if (status.value === 'loading') return 'Buscando…'
  if (status.value === 'ok' || status.value === 'failed') return 'No detectada'
  return 'Se detecta al pegar'
})

function pickArt(kind: ArtKind) {
  form.art = kind
  form.coverMode = 'auto'
  touched.cover = true
}
const dragOver = ref(false)
const uploadError = ref('')

function pickCover(mode: CoverMode) {
  if (mode === 'repo' && !form.repoImage) return
  if (mode === 'custom' && !form.customImage) {
    fileEl.value?.click()
    return
  }
  form.coverMode = mode
  touched.cover = true
}

async function handleFile(file: File | undefined) {
  if (!file) return
  uploadError.value = ''
  try {
    form.customImage = await fileToCover(file)
    form.coverMode = 'custom'
    touched.cover = true
  } catch (e) {
    uploadError.value = e instanceof Error ? e.message : 'No se pudo leer la imagen.'
  }
}
function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  handleFile(input.files?.[0])
  input.value = ''
}
function onDrop(e: DragEvent) {
  dragOver.value = false
  handleFile(e.dataTransfer?.files?.[0])
}

/* ───────────── Etiquetas ───────────── */
function normalizeTag(raw: string) {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, '-').toLowerCase().slice(0, 24)
}
function addTag(raw: string) {
  const tag = normalizeTag(raw)
  if (tag && !form.tags.includes(tag) && form.tags.length < MAX_TAGS) form.tags.push(tag)
}
function commitTag() {
  addTag(tagDraft.value)
  tagDraft.value = ''
}
/** Un espacio o una coma separan etiquetas (también al pegar texto con varias) */
function onTagInput() {
  if (!/[\s,;]/.test(tagDraft.value)) return
  const parts = tagDraft.value.split(/[\s,;]+/)
  const rest = parts.pop() ?? ''
  parts.forEach(addTag)
  tagDraft.value = rest
}
watch(tagDraft, onTagInput) // cubre escribir, pegar y teclados móviles/IME

function onTagKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) return // Ctrl/⌘ + Enter guarda el formulario
  if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
    e.preventDefault()
    e.stopPropagation()
    if (tagDraft.value.trim()) commitTag()
  } else if (e.key === 'Tab' && tagDraft.value.trim()) {
    e.preventDefault()
    commitTag()
  } else if (e.key === 'Backspace' && !tagDraft.value && form.tags.length) {
    // Retrocede: la última etiqueta vuelve al campo para editarla
    e.preventDefault()
    tagDraft.value = form.tags.pop() ?? ''
  }
}
function onTagPaste(e: ClipboardEvent) {
  const text = e.clipboardData?.getData('text')
  if (!text) return
  e.preventDefault()
  tagDraft.value += text
  onTagInput()
}
function removeTag(t: string) {
  form.tags = form.tags.filter((x) => x !== t)
  tagEl.value?.focus()
}

// La etiqueta que se está escribiendo ya aparece en la vista previa
const draftTag = computed(() => normalizeTag(tagDraft.value))
const previewTags = computed(() =>
  draftTag.value && !form.tags.includes(draftTag.value) && form.tags.length < MAX_TAGS
    ? [...form.tags, draftTag.value]
    : form.tags,
)

/* ───────────── Vista previa (misma card que la colección) ───────────── */
const preview = computed<LinkItem>(() => ({
  id: draftId.value,
  url: normalizeUrl(form.url) ?? form.url,
  title: form.title.trim() || 'Título del repositorio',
  description: form.description.trim() || 'La descripción aparecerá aquí.',
  tags: previewTags.value,
  collectionId: form.collectionId,
  coverMode: form.coverMode,
  repoImage: form.repoImage || undefined,
  customImage: form.customImage || undefined,
  art: form.art,
  favorite: form.favorite,
  createdAt: Date.now(),
}))

/* ───────────── Guardar ───────────── */
const titleError = ref(false)

function save() {
  commitTag()
  const url = normalizeUrl(form.url)
  if (!url) {
    status.value = form.url.trim() ? 'invalid' : 'idle'
    bump('url')
    urlEl.value?.focus()
    return
  }
  const title = form.title.trim()
  if (!title) {
    titleError.value = true
    bump('title')
    titleEl.value?.focus()
    return
  }

  let mode = form.coverMode
  if (mode === 'repo' && !form.repoImage) mode = 'auto'
  if (mode === 'custom' && !form.customImage) mode = 'auto'

  const draft: LinkDraft = {
    id: editingId.value ?? draftId.value,
    url,
    title,
    description: form.description.trim(),
    tags: [...form.tags],
    collectionId: form.collectionId,
    coverMode: mode,
    art: form.art,
    repoImage: form.repoImage || undefined,
    customImage: form.customImage || undefined,
    favorite: form.favorite,
  }
  if (editingId.value) lib.updateLink(editingId.value, draft)
  else lib.addLink(draft)
  closeModal()
}

/* ───────────── Apertura / cierre ───────────── */
function reset() {
  clearTimeout(timer)
  ctrl?.abort()
  Object.assign(form, {
    url: '',
    title: '',
    description: '',
    coverMode: 'repo', // por defecto, la imagen del repositorio; si no tiene, pasa a la ilustración
    art: 'generic',
    repoImage: '',
    customImage: '',
    collectionId: lib.currentCollectionId.value,
    tags: [],
    favorite: false,
  })
  Object.assign(touched, { title: false, description: false, cover: false })
  tagDraft.value = ''
  status.value = 'idle'
  foundLabels.value = []
  lastUrl = ''
  uploadError.value = ''
  titleError.value = false
  draftId.value = uid()
  form.art = defaultArt(draftId.value)
}

function load(link: LinkItem) {
  reset()
  Object.assign(form, {
    url: link.url,
    title: link.title,
    description: link.description,
    coverMode: link.coverMode,
    art: link.art ?? artFor(link.id, lib.collectionById(link.collectionId)),
    repoImage: link.repoImage ?? '',
    customImage: link.customImage ?? '',
    collectionId: link.collectionId,
    tags: [...link.tags],
    favorite: link.favorite,
  })
  Object.assign(touched, { title: true, description: true, cover: true })
  lastUrl = link.url // no se vuelve a leer el enlace al editar
  draftId.value = link.id
}

watch(modalOpen, async (open) => {
  if (!open) {
    clearTimeout(timer)
    ctrl?.abort()
    return
  }
  const link = editingId.value ? lib.getLink(editingId.value) : undefined
  if (link) load(link)
  else reset()
  await nextTick()
  setTimeout(() => urlEl.value?.focus(), 140)
})

watch(
  () => form.title,
  (v) => {
    if (v.trim()) titleError.value = false
  },
)

function onKey(e: KeyboardEvent) {
  if (!modalOpen.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeModal()
  } else if (e.key === 'Enter' && (isMac ? e.metaKey : e.ctrlKey)) {
    e.preventDefault()
    save()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  clearTimeout(timer)
})

const heading = computed(() => (editingId.value ? 'Editar repositorio' : 'Añadir repositorio'))
const seed = computed(() => hash(draftId.value))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="modalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6 backdrop-blur-[6px]"
        @mousedown.self="closeModal"
      >
        <div
          class="modal-panel flex max-h-full w-full max-w-[880px] flex-col overflow-hidden rounded-[28px] bg-card shadow-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="heading"
        >
          <!-- Cabecera -->
          <header class="flex items-center gap-4 px-7 pb-5 pt-6">
            <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Icon :name="editingId ? 'pencil' : 'plus'" :size="22" :stroke="2" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="text-[22px] font-bold leading-tight tracking-tight">{{ heading }}</h2>
              <p class="text-[14.5px] text-gray-500">
                Guarda el enlace en tu colección. Solo se abre al hacer clic, sin cuentas ni permisos.
              </p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              class="focus-ring grid size-10 place-items-center rounded-xl border border-line text-gray-500 transition-all duration-300 ease-spring hover:rotate-90 hover:bg-surface hover:text-fg active:scale-90"
              @click="closeModal"
            >
              <Icon name="x" :size="18" />
            </button>
          </header>

          <div class="flex min-h-0 flex-1 border-t border-line">
            <!-- Formulario -->
            <div class="min-w-0 flex-1 space-y-5 overflow-y-auto px-7 py-6">
              <!-- Enlace y colección (el aviso ocupa todo el ancho de la fila) -->
              <div>
                <div class="grid grid-cols-[minmax(0,1fr)_11rem] items-start gap-4">
                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="m-url">Enlace del repositorio</label>
                    <div
                      class="flex h-12 items-center gap-3 rounded-xl border bg-card px-3.5 transition-all duration-300 ease-out-expo focus-within:border-indigo-500 focus-within:shadow-[0_0_0_4px_rgb(99_102_241/0.14)]"
                      :class="[
                        banner?.tone === 'error' ? 'border-rose-300' : 'border-line hover:border-gray-300',
                        shake.url ? 'animate-shake' : '',
                      ]"
                    >
                      <Icon name="link" :size="18" class="text-gray-400" />
                      <input
                        id="m-url"
                        ref="urlEl"
                        v-model="form.url"
                        type="text"
                        spellcheck="false"
                        autocomplete="off"
                        placeholder="https://github.com/usuario/repo"
                        class="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-gray-400"
                      />
                      <Transition name="fade">
                        <Icon v-if="status === 'loading'" name="loader" :size="17" class="animate-spin-fast text-indigo-500" />
                      </Transition>
                    </div>
                  </div>

                  <div>
                    <p class="mb-2 text-sm font-semibold">Colección</p>
                    <Dropdown panel-class="w-full max-h-60 overflow-y-auto" class="w-full">
                      <template #trigger="{ toggle, open }">
                        <button
                          type="button"
                          class="focus-ring flex h-12 w-full items-center gap-3 rounded-xl border bg-card px-3.5 text-[15px] transition-all duration-300"
                          :class="open ? 'border-indigo-500 shadow-[0_0_0_4px_rgb(99_102_241/0.14)]' : 'border-line hover:border-gray-300'"
                          @click="toggle"
                        >
                          <span class="size-2.5 shrink-0 rounded-[3px] transition-colors duration-300" :style="{ background: collection?.color ?? UNSORTED_COLOR }" />
                          <span class="flex-1 truncate text-left">{{ collection?.name ?? 'Sin clasificar' }}</span>
                          <Icon name="chevron-down" :size="17" class="text-gray-400 transition-transform duration-300 ease-spring" :class="open ? 'rotate-180' : ''" />
                        </button>
                      </template>
                      <template #default="{ close }">
                        <button
                          v-for="c in [...lib.collections.value, null]"
                          :key="c?.id ?? 'none'"
                          type="button"
                          class="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors hover:bg-surface"
                          :class="form.collectionId === (c?.id ?? null) ? 'font-medium text-indigo-600' : 'text-gray-700'"
                          @click="((form.collectionId = c?.id ?? null), close())"
                        >
                          <span class="size-2.5 rounded-[3px]" :style="{ background: c?.color ?? UNSORTED_COLOR }" />
                          <span class="flex-1 truncate text-left">{{ c?.name ?? 'Sin clasificar' }}</span>
                          <Icon v-if="form.collectionId === (c?.id ?? null)" name="check" :size="15" :stroke="2.4" class="animate-pop" />
                        </button>
                      </template>
                    </Dropdown>
                  </div>
                </div>

                <div class="relative mt-2.5 min-h-0">
                  <Transition name="banner" mode="out-in">
                    <div
                      v-if="banner"
                      :key="banner.key"
                      class="flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[14px] leading-snug"
                      :class="TONES[banner.tone]"
                    >
                      <span class="grid size-6 shrink-0 place-items-center rounded-full text-white" :class="ICON_TONES[banner.tone]">
                        <Icon :name="banner.icon" :size="14" :stroke="2.6" :class="banner.spin ? 'animate-spin-fast' : ''" />
                      </span>
                      {{ banner.text }}
                    </div>
                  </Transition>
                </div>
              </div>

              <!-- Título -->
              <div>
                <label class="mb-2 block text-sm font-semibold" for="m-title">Título</label>
                <div
                  class="flex h-12 items-center gap-3 rounded-xl border bg-card px-3.5 transition-all duration-300 ease-out-expo focus-within:border-indigo-500 focus-within:shadow-[0_0_0_4px_rgb(99_102_241/0.14)]"
                  :class="[titleError ? 'border-rose-300' : 'border-line hover:border-gray-300', shake.title ? 'animate-shake' : '']"
                >
                  <Icon name="type" :size="18" class="text-gray-400" />
                  <input
                    id="m-title"
                    ref="titleEl"
                    v-model="form.title"
                    type="text"
                    maxlength="90"
                    placeholder="Nombre del repositorio"
                    class="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-gray-400"
                    @input="touched.title = true"
                  />
                </div>
              </div>

              <!-- Descripción -->
              <div>
                <div class="mb-2 flex items-center justify-between">
                  <label class="text-sm font-semibold" for="m-desc">Descripción</label>
                  <span class="text-[13px] tabular-nums" :class="form.description.length >= MAX_DESC ? 'text-rose-500' : 'text-gray-400'">
                    {{ form.description.length }} / {{ MAX_DESC }}
                  </span>
                </div>
                <textarea
                  id="m-desc"
                  v-model="form.description"
                  :maxlength="MAX_DESC"
                  rows="3"
                  placeholder="¿Para qué sirve este enlace?"
                  class="w-full resize-none rounded-xl border border-line bg-card px-3.5 py-3 text-[15px] leading-snug outline-none transition-all duration-300 ease-out-expo placeholder:text-gray-400 hover:border-gray-300 focus:border-indigo-500 focus:shadow-[0_0_0_4px_rgb(99_102_241/0.14)]"
                  @input="touched.description = true"
                />
              </div>

              <!-- Etiquetas -->
              <div>
                <p class="mb-2 flex items-baseline justify-between text-sm font-semibold">
                  Etiquetas
                  <span class="text-xs font-normal text-gray-400">Espacio o Enter para crear</span>
                </p>
                <div
                  class="relative flex min-h-12 cursor-text flex-wrap items-center gap-1.5 rounded-xl border border-line bg-card px-2.5 py-2 transition-all duration-300 ease-out-expo hover:border-gray-300 focus-within:border-indigo-500 focus-within:shadow-[0_0_0_4px_rgb(99_102_241/0.14)]"
                  @click="tagEl?.focus()"
                >
                  <TransitionGroup name="chip" tag="span" class="contents">
                    <span
                      v-for="t in form.tags"
                      :key="t"
                      class="flex items-center gap-1 rounded-lg border border-transparent bg-indigo-50 py-1 pl-2.5 pr-1.5 text-[13.5px] font-medium text-indigo-700"
                    >
                      {{ t }}
                      <button
                        type="button"
                        :aria-label="`Quitar ${t}`"
                        class="grid size-4 place-items-center rounded text-indigo-400 transition hover:bg-indigo-100 hover:text-indigo-700"
                        @click.stop="removeTag(t)"
                      >
                        <Icon name="x" :size="12" :stroke="2.4" />
                      </button>
                    </span>
                  </TransitionGroup>

                  <!-- Etiqueta en curso: se convierte en chip en cuanto se escribe, y queda al lado de las demás -->
                  <span
                    v-if="form.tags.length < MAX_TAGS"
                    class="relative flex items-center gap-1.5 rounded-lg border py-1 pl-2 pr-2.5 text-[13.5px] font-medium transition-all duration-300 ease-spring"
                    :class="
                      tagDraft
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                        : 'border-dashed border-gray-300 text-gray-500 hover:border-indigo-300 focus-within:border-solid focus-within:border-indigo-400 focus-within:bg-indigo-50/60'
                    "
                  >
                    <Icon
                      name="plus"
                      :size="13"
                      :stroke="2.4"
                      class="shrink-0 transition-all duration-300 ease-spring"
                      :class="tagDraft ? 'w-0 -rotate-90 scale-0 opacity-0' : 'opacity-70'"
                    />
                    <span class="relative inline-grid items-center">
                    <span aria-hidden="true" class="invisible col-start-1 row-start-1 whitespace-pre pr-0.5">
                      {{ tagDraft || (form.tags.length ? 'Otra etiqueta…' : 'Escribe una etiqueta…') }}
                    </span>
                    <input
                      ref="tagEl"
                      v-model="tagDraft"
                      type="text"
                      maxlength="24"
                      spellcheck="false"
                      autocomplete="off"
                      :placeholder="form.tags.length ? 'Otra etiqueta…' : 'Escribe una etiqueta…'"
                      class="col-start-1 row-start-1 w-full min-w-0 bg-transparent outline-none placeholder:font-normal placeholder:text-gray-400"
                      @keydown="onTagKey"
                      @paste="onTagPaste"
                      @blur="commitTag"
                    />
                    </span>
                  </span>
                </div>
              </div>

              <!-- Portada -->
              <div>
                <p class="mb-2 text-sm font-semibold">Imagen de portada</p>
                <div class="grid grid-cols-3 items-start gap-3">
                  <!-- Imagen del repo -->
                  <button
                    type="button"
                    :disabled="!form.repoImage"
                    class="focus-ring group text-left"
                    :class="!form.repoImage && form.coverMode !== 'repo' ? 'opacity-60' : ''"
                    @click="pickCover('repo')"
                  >
                    <span
                      class="relative block h-[88px] overflow-hidden rounded-xl border-2 bg-surface transition-all duration-300 ease-out-expo"
                      :class="form.coverMode === 'repo' ? 'border-indigo-500 shadow-[0_0_0_4px_rgb(99_102_241/0.14)]' : 'border-line group-hover:border-gray-300'"
                    >
                      <img v-if="form.repoImage" :src="form.repoImage" alt="" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                      <span v-else class="grid h-full place-items-center text-gray-300"><Icon name="image" :size="26" :stroke="1.5" /></span>
                      <Transition name="fade">
                        <span v-if="form.coverMode === 'repo'" class="absolute right-1.5 top-1.5 grid size-6 animate-pop place-items-center rounded-full bg-indigo-600 text-white">
                          <Icon name="check" :size="13" :stroke="3" />
                        </span>
                      </Transition>
                    </span>
                    <span class="mt-2 block text-sm font-semibold">Imagen del repo</span>
                    <span class="block text-[13px] text-gray-400">{{ repoHint }}</span>
                  </button>

                  <!-- Imagen propia -->
                  <div
                    class="group text-left"
                    @dragover.prevent="dragOver = true"
                    @dragleave="dragOver = false"
                    @drop.prevent="onDrop"
                  >
                    <button
                      type="button"
                      class="focus-ring relative block h-[88px] w-full overflow-hidden rounded-xl border-2 transition-all duration-300 ease-out-expo"
                      :class="[
                        form.coverMode === 'custom' && form.customImage
                          ? 'border-indigo-500 shadow-[0_0_0_4px_rgb(99_102_241/0.14)]'
                          : dragOver
                            ? 'scale-[1.03] border-dashed border-indigo-400 bg-indigo-50'
                            : 'border-dashed border-gray-300 bg-surface/60 hover:border-indigo-300 hover:bg-indigo-50/50',
                      ]"
                      @click="form.customImage ? pickCover('custom') : fileEl?.click()"
                    >
                      <img v-if="form.customImage" :src="form.customImage" alt="" class="h-full w-full object-cover" />
                      <span v-else class="flex h-full flex-col items-center justify-center gap-1 text-gray-500">
                        <Icon name="upload" :size="19" class="transition-transform duration-300 ease-spring group-hover:-translate-y-0.5" />
                        <span class="text-[13px] font-medium">Subir imagen</span>
                        <span class="text-xs text-gray-400">PNG o JPG</span>
                      </span>
                      <Transition name="fade">
                        <span v-if="form.coverMode === 'custom' && form.customImage" class="absolute right-1.5 top-1.5 grid size-6 animate-pop place-items-center rounded-full bg-indigo-600 text-white">
                          <Icon name="check" :size="13" :stroke="3" />
                        </span>
                      </Transition>
                    </button>
                    <input ref="fileEl" type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="onFileChange" />
                    <span class="mt-2 block text-sm font-semibold">Mi propia imagen</span>
                    <span v-if="uploadError" class="block text-[13px] text-rose-500">{{ uploadError }}</span>
                    <button
                      v-else-if="form.customImage"
                      type="button"
                      class="block text-[13px] text-indigo-600 hover:underline"
                      @click="fileEl?.click()"
                    >
                      Cambiar imagen
                    </button>
                    <span v-else class="block text-[13px] text-gray-400">Arrastra o elige</span>
                  </div>

                  <!-- Ilustración (se elige en la galería de abajo) -->
                  <button type="button" class="focus-ring group text-left" @click="pickCover('auto')">
                    <span
                      class="relative block h-[88px] overflow-hidden rounded-xl border-2 transition-all duration-300 ease-out-expo"
                      :class="illustrationOpen ? 'border-indigo-500 shadow-[0_0_0_4px_rgb(99_102_241/0.14)]' : 'border-line group-hover:border-gray-300'"
                    >
                      <Transition name="fade-swap">
                        <span :key="form.art" class="art-still absolute inset-0 block transition-transform duration-500 group-hover:scale-105">
                          <CoverArt :kind="form.art" :tint="collection?.color ?? UNSORTED_COLOR" :seed="seed" />
                        </span>
                      </Transition>
                      <Transition name="fade">
                        <span v-if="illustrationOpen" class="absolute right-1.5 top-1.5 grid size-6 animate-pop place-items-center rounded-full bg-indigo-600 text-white">
                          <Icon name="check" :size="13" :stroke="3" />
                        </span>
                      </Transition>
                    </span>
                    <span class="mt-2 block text-sm font-semibold">Ilustración</span>
                    <span class="block text-[13px] text-gray-400">{{ artLabel }}</span>
                  </button>
                </div>

                <!-- Galería de ilustraciones: se despliega al elegir “Ilustración” -->
                <div
                  class="grid transition-[grid-template-rows,opacity] duration-500 ease-out-expo"
                  :class="illustrationOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
                  :aria-hidden="!illustrationOpen"
                >
                  <div class="overflow-hidden">
                    <div class="px-1 pb-1 pt-4">
                      <div class="grid grid-cols-5 gap-x-2.5 gap-y-3">
                        <button
                          v-for="a in ART_OPTIONS"
                          :key="a.kind"
                          type="button"
                          :title="a.label"
                          :tabindex="illustrationOpen ? 0 : -1"
                          class="focus-ring text-left"
                          @click="pickArt(a.kind)"
                        >
                          <span
                            class="art-still relative block aspect-[2/1] overflow-hidden rounded-lg border-2 transition-all duration-300 ease-out-expo"
                            :class="form.art === a.kind ? 'border-indigo-500 shadow-[0_0_0_3px_rgb(99_102_241/0.14)]' : 'border-line hover:-translate-y-0.5 hover:border-gray-300'"
                          >
                            <CoverArt :kind="a.kind" :tint="collection?.color ?? UNSORTED_COLOR" :seed="seed" />
                            <Transition name="fade">
                              <span v-if="form.art === a.kind" class="absolute right-1 top-1 grid size-4 animate-pop place-items-center rounded-full bg-indigo-600 text-white">
                                <Icon name="check" :size="10" :stroke="3.2" />
                              </span>
                            </Transition>
                          </span>
                          <span
                            class="mt-1 block truncate text-center text-[11.5px] transition-colors"
                            :class="form.art === a.kind ? 'font-semibold text-indigo-600' : 'text-gray-500'"
                          >
                            {{ a.label }}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Vista previa -->
            <aside class="hidden w-[286px] shrink-0 border-l border-line bg-surface/70 px-6 py-6 md:block">
              <p class="text-xs font-semibold uppercase tracking-[0.14em] text-gray-400">Vista previa</p>
              <p class="mt-1 text-[14.5px] text-gray-500">Así se verá en tu colección</p>

              <div class="mt-4 animate-fade-up [animation-delay:120ms]">
                <LinkCard :link="preview" preview @favorite="form.favorite = !form.favorite" />
              </div>

              <p class="mt-4 flex items-start gap-2.5 text-[13.5px] leading-snug text-gray-500">
                <Icon name="external" :size="16" class="mt-0.5 text-indigo-500" />
                Al hacer clic en la card se abrirá el enlace en tu navegador.
              </p>
            </aside>
          </div>

          <!-- Pie -->
          <footer class="flex items-center gap-3 border-t border-line px-7 py-4">
            <label class="flex cursor-pointer items-center gap-3 text-[14.5px]">
              <Switch v-model="form.favorite" />
              Marcar como favorito
            </label>
            <div class="ml-auto flex items-center gap-3">
              <button
                type="button"
                class="focus-ring h-11 rounded-xl border border-line px-5 text-[14.5px] font-medium transition-all duration-300 hover:bg-surface active:scale-95"
                @click="closeModal"
              >
                Cancelar
              </button>
              <button
                type="button"
                class="focus-ring group flex h-11 items-center gap-2.5 rounded-xl bg-indigo-600 pl-4 pr-3 text-[14.5px] font-medium text-white shadow-[0_8px_20px_-6px_rgb(79_70_229/0.6)] transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-indigo-500 hover:shadow-[0_14px_26px_-8px_rgb(79_70_229/0.65)] active:translate-y-0 active:scale-95"
                @click="save"
              >
                <Icon name="check" :size="17" :stroke="2.4" class="transition-transform duration-500 ease-spring group-hover:scale-125" />
                {{ editingId ? 'Guardar cambios' : 'Guardar repositorio' }}
                <kbd class="rounded-md bg-white/20 px-1.5 py-0.5 font-sans text-xs">{{ isMac ? '⌘ ↵' : 'Ctrl ↵' }}</kbd>
              </button>
            </div>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
