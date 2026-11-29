<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { LinkItem } from '@/types'
import CoverArt from './CoverArt.vue'
import Icon from './Icon.vue'
import FavoriteButton from './FavoriteButton.vue'
import TagOverflow from './TagOverflow.vue'
import { resolveCover, UNSORTED_COLOR } from '@/lib/art'
import { useLibrary } from '@/stores/library'
import { useContextMenu } from '@/composables/useContextMenu'
import { copyText, openExternal } from '@/composables/openLink'
import { useToast } from '@/composables/useToast'
import { openEdit } from '@/stores/ui'
import { useSync } from '@/composables/useSync'

/**
 * Card de un enlace guardado. Al hacer clic se abre la dirección en el navegador.
 * Con `preview` se usa dentro del modal: mismo aspecto, sin acciones.
 */
const props = defineProps<{ link: LinkItem; index?: number; preview?: boolean }>()
const emit = defineEmits<{ favorite: [] }>()

const lib = useLibrary()
const sync = useSync()
/* Durante la sincronización la card se cubre con un velo borroso y un icono girando */
const checking = computed(() => !props.preview && sync.checking.value.has(props.link.id))
const menu = useContextMenu()
const toast = useToast()

/* Preferencias visuales: solo ocultan; las etiquetas siguen existiendo y filtrando igual */
const noCollection = computed(() => lib.cardPrefs.value.hideCollection)
const noTitle = computed(() => lib.cardPrefs.value.hideTitle)
const noDescription = computed(() => lib.cardPrefs.value.hideDescription)
const noTags = computed(() => lib.cardPrefs.value.hideTags)

const collection = computed(() => lib.collectionById(props.link.collectionId))
const hasTags = computed(() => props.link.tags.length > 0 && !noTags.value)
/* Con el nombre oculto, la portada ocupa su hueco; si tampoco queda nada debajo, ocupa toda esa franja (51 px) y la card conserva su tamaño */
const hasBody = computed(() => !noTitle.value || !noDescription.value || hasTags.value)
const coverPad = computed(() => (!noTitle.value ? 'h-0' : hasBody.value ? 'h-[25px]' : 'h-[51px]'))
const cover = computed(() => resolveCover(props.link, collection.value))
const badge = computed(() => collection.value?.badge ?? 'Sin clasificar')
const dot = computed(() => collection.value?.color ?? UNSORTED_COLOR)

const isSelected = computed(() => !props.preview && lib.selected.value.includes(props.link.id))
const selectionMode = computed(() => !props.preview && lib.selected.value.length > 0)
const isFlashing = computed(() => !props.preview && lib.highlightId.value === props.link.id)

/* Imagen remota: se muestra con fundido y, si falla, se cae a la ilustración */
const imgFailed = ref(false)
const imgLoaded = ref(false)
watch(
  () => cover.value.src,
  () => {
    imgFailed.value = false
    imgLoaded.value = false
  },
)
const showImg = computed(() => !!cover.value.src && !imgFailed.value)
const coverKey = computed(() => (showImg.value ? cover.value.src : cover.value.art))

/* Etiquetas en una sola línea. El chip “+N” queda fijo a la derecha: las etiquetas que no
   caben antes de él se ocultan y pasan a su popup. Se mide con el layout real (sin estimar anchos). */
const tagsRow = ref<HTMLElement | null>(null)
const chipsEl = ref<HTMLElement | null>(null)
const shownCount = ref(props.link.tags.length)
const hiddenTags = computed(() => props.link.tags.slice(shownCount.value))
let ro: ResizeObserver | undefined
let fitToken = 0

function countFitting(): number {
  const box = chipsEl.value
  if (!box) return shownCount.value
  const chips = Array.from(box.querySelectorAll<HTMLElement>('[data-chip]'))
  const limit = box.clientWidth + 0.5
  let n = 0
  for (const c of chips) {
    if (c.offsetLeft + c.offsetWidth > limit) break
    n++
  }
  return n
}

async function fitTags() {
  const token = ++fitToken
  // Al aparecer el “+N” la zona de chips se estrecha: se repite hasta que el resultado se estabiliza
  for (let i = 0; i < props.link.tags.length + 2; i++) {
    const n = countFitting()
    if (n === shownCount.value) return
    shownCount.value = n
    await nextTick()
    if (token !== fitToken) return
  }
}

let raf = 0
function scheduleFit() {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(fitTags)
}
function observeAll() {
  ro?.disconnect()
  if (!ro || !tagsRow.value) return
  ro.observe(tagsRow.value)
  // Cada chip se observa: si la tipografía termina de cargar, cambia su ancho y se recalcula
  chipsEl.value?.querySelectorAll('[data-chip]').forEach((c) => ro!.observe(c))
}

onMounted(() => {
  ro = new ResizeObserver(scheduleFit)
  observeAll()
  fitTags()
  document.fonts?.ready.then(scheduleFit)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
})
watch(
  // También al volver a mostrar las etiquetas: la fila se crea de nuevo y hay que medirla
  () => [props.link.tags.join('\u0000'), noTags.value],
  async () => {
    shownCount.value = props.link.tags.length
    await nextTick()
    observeAll()
    fitTags()
  },
)

/* Brillo que sigue al cursor */
const root = ref<HTMLElement | null>(null)
function onMove(e: PointerEvent) {
  if (props.preview || !root.value) return
  const r = root.value.getBoundingClientRect()
  root.value.style.setProperty('--mx', `${e.clientX - r.left}px`)
  root.value.style.setProperty('--my', `${e.clientY - r.top}px`)
}

/* Acciones */
const pulsing = ref(false)
function pulse() {
  pulsing.value = false
  requestAnimationFrame(() => {
    pulsing.value = true
    setTimeout(() => (pulsing.value = false), 650)
  })
}

function open() {
  pulse()
  lib.openLink(props.link)
}

function onClick(e: MouseEvent) {
  if (props.preview) return
  if (e.metaKey || e.ctrlKey || selectionMode.value) {
    lib.toggleSelect(props.link.id)
    return
  }
  open()
}

function onKey(e: KeyboardEvent) {
  if (props.preview) return
  if (e.key === 'Enter') {
    e.preventDefault()
    open()
  } else if (e.key === ' ') {
    e.preventDefault()
    lib.toggleSelect(props.link.id)
  }
}

function onFavorite() {
  if (props.preview) emit('favorite')
  else lib.toggleFavorite(props.link.id)
}

function onTag(tag: string) {
  if (!props.preview) lib.toggleTag(tag)
}

async function copyLink() {
  const ok = await copyText(props.link.url)
  toast.push(ok ? { message: 'Enlace copiado', tone: 'info' } : { message: 'No se pudo copiar', tone: 'error' })
}

function onContext(e: MouseEvent) {
  if (props.preview) return
  const l = props.link
  menu.show(e, [
    { label: 'Abrir en Gituby', icon: 'external', onSelect: open },
    { label: 'Abrir en el navegador', icon: 'external', onSelect: () => void openExternal(l.url) },
    { label: 'Copiar enlace', icon: 'copy', onSelect: copyLink },
    { separator: true },
    { label: l.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos', icon: 'star', onSelect: () => lib.toggleFavorite(l.id) },
    { label: 'Editar', icon: 'pencil', onSelect: () => openEdit(l.id) },
    { label: isSelected.value ? 'Quitar de la selección' : 'Seleccionar', icon: 'select', onSelect: () => lib.toggleSelect(l.id) },
    { separator: true },
    { label: 'Eliminar', icon: 'trash', danger: true, onSelect: () => lib.removeLinks([l.id]) },
  ])
}
</script>

<template>
  <article
    ref="root"
    :role="preview ? undefined : 'link'"
    :tabindex="preview ? undefined : 0"
    :aria-label="preview ? undefined : `Abrir ${link.title}`"
    :title="noTitle && !preview ? link.title : undefined"
    class="focus-ring group relative flex flex-col overflow-hidden rounded-2xl border bg-card transition-all duration-500 ease-out-expo"
    :class="[
      preview ? 'border-line shadow-card' : 'cursor-pointer shadow-card hover:-translate-y-1.5 hover:shadow-card-hover active:translate-y-0 active:scale-[0.985]',
      isSelected ? 'border-indigo-500 ring-2 ring-indigo-500/40' : 'border-line hover:border-indigo-200',
      isFlashing ? 'highlight-ring' : '',
      pulsing ? 'open-pulse' : '',
    ]"
    :style="{ '--i': Math.min(index ?? 0, 14) }"
    @click="onClick"
    @keydown="onKey"
    @contextmenu="onContext"
    @pointermove="onMove"
  >
    <!-- Portada. El filtro (saturate) va solo en la capa de la imagen: un `filter` en un ancestro de elementos con
         backdrop-blur (la etiqueta de colección y el botón de favorito) hace que WebKitGTK pinte esa capa en (0,0) de la ventana. -->
    <div class="relative overflow-hidden bg-surface">
      <div class="aspect-[2/1]" />
      <div class="transition-[height] duration-500 ease-out-expo" :class="coverPad" />
      <Transition name="fade-swap">
        <div
          :key="coverKey"
          class="absolute inset-0 transition-[transform,filter] duration-700 ease-out-expo group-hover:scale-[1.06]"
          :class="link.broken ? 'saturate-[.3]' : ''"
        >
          <!-- Con el nombre oculto la portada es más alta que 2:1: la imagen se muestra entera y el resto se rellena con ella desenfocada -->
          <img
            v-if="showImg && noTitle"
            :src="cover.src"
            alt=""
            aria-hidden="true"
            draggable="false"
            class="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl transition-opacity duration-500"
            :class="imgLoaded ? 'opacity-60' : 'opacity-0'"
          />
          <img
            v-if="showImg"
            :src="cover.src"
            alt=""
            draggable="false"
            class="relative h-full w-full transition-opacity duration-500"
            :class="[noTitle ? 'object-contain' : 'object-cover', imgLoaded ? 'opacity-100' : 'opacity-0']"
            @load="imgLoaded = true"
            @error="imgFailed = true"
          />
          <CoverArt v-else :kind="cover.art" :tint="cover.tint" :seed="cover.seed" />
        </div>
      </Transition>

      <!-- Brillo bajo el cursor -->
      <div
        v-if="!preview"
        class="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style="background: radial-gradient(220px circle at var(--mx, 50%) var(--my, 50%), rgb(255 255 255 / 0.38), transparent 65%)"
      />

      <!-- Colección -->
      <span
        v-if="!noCollection"
        class="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-card/90 py-1 pl-2 pr-2.5 text-xs font-medium shadow-[0_1px_3px_rgb(0_0_0/0.1)] backdrop-blur transition-transform duration-500 ease-spring group-hover:scale-105"
      >
        <span class="size-1.5 rounded-full" :style="{ background: dot }" />
        <Transition name="fade-swap" mode="out-in">
          <span :key="badge">{{ badge }}</span>
        </Transition>
      </span>

      <!-- Favorito -->
      <div class="absolute right-2.5 top-2.5">
        <FavoriteButton :active="link.favorite" @toggle="onFavorite" />
      </div>

      <!-- Desincronizado: el enlace ya no existe -->
      <span
        v-if="link.broken"
        class="absolute bottom-2.5 flex items-center gap-1 rounded-full bg-amber-500 px-2 py-1 text-[11px] font-semibold text-white shadow-[0_2px_6px_rgb(0_0_0/0.2)] transition-all duration-300"
        :class="selectionMode ? 'left-9' : 'left-2.5'"
      >
        <Icon name="unlink" :size="12" :stroke="2.4" />
        Desincronizado
      </span>

      <!-- Indicador de selección -->
      <Transition name="fade">
        <span
          v-if="selectionMode"
          class="absolute bottom-2.5 left-2.5 grid size-5 place-items-center rounded-full border-2 transition-all duration-300 ease-spring"
          :class="isSelected ? 'scale-110 border-indigo-600 bg-indigo-600 text-white' : 'border-white bg-black/20 text-transparent'"
        >
          <Icon name="check" :size="13" :stroke="3" />
        </span>
      </Transition>

      <!-- Flecha de apertura -->
      <span
        v-if="!preview && !selectionMode"
        class="absolute bottom-2.5 right-2.5 grid size-8 translate-y-2 scale-75 place-items-center rounded-full bg-card/95 text-fg opacity-0 shadow-[0_4px_12px_rgb(0_0_0/0.18)] transition-all duration-500 ease-spring group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100"
      >
        <Icon name="arrow-up-right" :size="15" :stroke="2.1" class="transition-transform duration-300 group-hover:rotate-12" />
      </span>
    </div>

    <!-- Contenido -->
    <div v-if="hasBody" class="flex flex-1 flex-col px-4 pb-4" :class="noTitle ? 'pt-3' : 'pt-3.5'">
      <h3 v-if="!noTitle" class="truncate text-[15.5px] font-semibold leading-snug tracking-tight">{{ link.title }}</h3>
      <p
        v-if="!noDescription"
        class="line-clamp-2 h-9 overflow-hidden text-[13px] leading-[18px] text-gray-500"
        :class="noTitle ? '' : 'mt-1'"
      >{{ link.description }}</p>

      <div v-if="hasTags" ref="tagsRow" class="flex h-6 items-center gap-1.5" :class="noTitle && noDescription ? '' : 'mt-3'">
        <div ref="chipsEl" class="relative flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
          <button
            v-for="(t, i) in link.tags"
            :key="t"
            type="button"
            data-chip
            :tabindex="-1"
            :aria-hidden="i >= shownCount"
            class="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors duration-300"
            :class="[
              i >= shownCount ? 'invisible' : '',
              !preview && lib.tagFilter.value.includes(t) ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600',
              preview ? 'cursor-default' : 'hover:bg-indigo-50 hover:text-indigo-700',
            ]"
            @click.stop="onTag(t)"
          >
            #{{ t }}
          </button>
        </div>
        <TagOverflow
          v-if="hiddenTags.length"
          :tags="hiddenTags"
          :active="lib.tagFilter.value"
          :interactive="!preview"
          @toggle="onTag"
        />
      </div>
    </div>

    <!-- Sincronizando: velo del tamaño de la card con efecto blur -->
    <Transition name="fade">
      <div
        v-if="checking"
        class="absolute inset-0 z-20 grid place-items-center bg-card/55 backdrop-blur-md"
        role="status"
        aria-label="Comprobando repositorio"
      >
        <div class="flex flex-col items-center gap-2.5">
          <span class="grid size-12 place-items-center rounded-full bg-card text-indigo-600 shadow-pop">
            <Icon name="refresh" :size="22" :stroke="2" class="animate-spin-fast" />
          </span>
          <span class="text-xs font-medium text-gray-600">Comprobando…</span>
        </div>
      </div>
    </Transition>
  </article>
</template>
