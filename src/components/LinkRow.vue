<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LinkItem } from '@/types'
import CoverArt from './CoverArt.vue'
import Icon from './Icon.vue'
import FavoriteButton from './FavoriteButton.vue'
import TagOverflow from './TagOverflow.vue'
import { resolveCover, UNSORTED_COLOR } from '@/lib/art'
import { hostOf } from '@/lib/utils'
import { useLibrary } from '@/stores/library'
import { useContextMenu } from '@/composables/useContextMenu'
import { copyText, openExternal } from '@/composables/openLink'
import { useToast } from '@/composables/useToast'
import { openEdit } from '@/stores/ui'
import { useSync } from '@/composables/useSync'

/** Misma información que la card, en una fila compacta (vista de lista) */
const props = defineProps<{ link: LinkItem; index?: number }>()

const lib = useLibrary()
const sync = useSync()
const checking = computed(() => sync.checking.value.has(props.link.id))
const menu = useContextMenu()
const toast = useToast()

const collection = computed(() => lib.collectionById(props.link.collectionId))
const cover = computed(() => resolveCover(props.link, collection.value))
const imgFailed = ref(false)
const showImg = computed(() => !!cover.value.src && !imgFailed.value)
const isSelected = computed(() => lib.selected.value.includes(props.link.id))
const selectionMode = computed(() => lib.selected.value.length > 0)
const isFlashing = computed(() => lib.highlightId.value === props.link.id)

function open() {
  lib.openLink(props.link)
}
function onClick(e: MouseEvent) {
  if (e.metaKey || e.ctrlKey || selectionMode.value) lib.toggleSelect(props.link.id)
  else open()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    open()
  } else if (e.key === ' ') {
    e.preventDefault()
    lib.toggleSelect(props.link.id)
  }
}
async function copyLink() {
  const ok = await copyText(props.link.url)
  toast.push(ok ? { message: 'Enlace copiado', tone: 'info' } : { message: 'No se pudo copiar', tone: 'error' })
}
function onContext(e: MouseEvent) {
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
    role="link"
    tabindex="0"
    :aria-label="`Abrir ${link.title}`"
    class="focus-ring group relative flex cursor-pointer items-center gap-4 rounded-2xl border bg-card p-2.5 pr-4 shadow-card transition-all duration-500 ease-out-expo hover:translate-x-1 hover:shadow-card-hover active:scale-[0.99]"
    :class="[
      isSelected ? 'border-indigo-500 ring-2 ring-indigo-500/40' : 'border-line hover:border-indigo-200',
      isFlashing ? 'highlight-ring' : '',
    ]"
    :style="{ '--i': Math.min(index ?? 0, 14) }"
    @click="onClick"
    @keydown="onKey"
    @contextmenu="onContext"
  >
    <div class="relative h-[62px] w-[124px] shrink-0 overflow-hidden rounded-xl bg-surface">
      <div class="h-full w-full transition-transform duration-700 ease-out-expo group-hover:scale-110">
        <img v-if="showImg" :src="cover.src" alt="" draggable="false" class="h-full w-full object-cover" @error="imgFailed = true" />
        <CoverArt v-else :kind="cover.art" :tint="cover.tint" :seed="cover.seed" />
      </div>
      <Transition name="fade">
        <span
          v-if="selectionMode"
          class="absolute left-1.5 top-1.5 grid size-5 place-items-center rounded-full border-2 transition-all duration-300 ease-spring"
          :class="isSelected ? 'scale-110 border-indigo-600 bg-indigo-600 text-white' : 'border-white bg-black/20 text-transparent'"
        >
          <Icon name="check" :size="11" :stroke="3" />
        </span>
      </Transition>
    </div>

    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2.5">
        <h3 class="truncate text-[16px] font-semibold tracking-tight">{{ link.title }}</h3>
        <span v-if="link.broken" class="flex shrink-0 items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">
          <Icon name="unlink" :size="12" :stroke="2.4" />
          Desincronizado
        </span>
        <span v-if="!lib.cardPrefs.value.hideCollection" class="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-gray-600">
          <span class="size-1.5 rounded-full" :style="{ background: collection?.color ?? UNSORTED_COLOR }" />
          {{ collection?.badge ?? 'Sin clasificar' }}
        </span>
      </div>
      <p v-if="!lib.cardPrefs.value.hideDescription" class="mt-0.5 truncate text-[14px] text-gray-500">{{ link.description }}</p>
    </div>

    <div v-if="!lib.cardPrefs.value.hideTags" class="hidden shrink-0 items-center gap-1.5 xl:flex">
      <span
        v-for="t in link.tags.slice(0, 3)"
        :key="t"
        class="rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600"
      >
        #{{ t }}
      </span>
      <TagOverflow v-if="link.tags.length > 3" :tags="link.tags.slice(3)" :active="lib.tagFilter.value" interactive @toggle="lib.toggleTag" />
    </div>

    <span class="hidden w-[150px] shrink-0 truncate text-[13px] text-gray-400 lg:block">{{ hostOf(link.url) }}</span>

    <FavoriteButton :active="link.favorite" size="sm" @toggle="lib.toggleFavorite(link.id)" />
    <span
      class="grid size-8 shrink-0 place-items-center rounded-full text-gray-300 transition-all duration-500 ease-spring group-hover:bg-indigo-600 group-hover:text-white group-hover:rotate-12"
    >
      <Icon name="arrow-up-right" :size="16" :stroke="2.1" />
    </span>

    <!-- Sincronizando: velo del tamaño de la fila con efecto blur -->
    <Transition name="fade">
      <div
        v-if="checking"
        class="absolute inset-0 z-20 flex items-center justify-center gap-3 rounded-2xl bg-card/55 backdrop-blur-md"
        role="status"
        aria-label="Comprobando repositorio"
      >
        <span class="grid size-9 place-items-center rounded-full bg-card text-indigo-600 shadow-pop">
          <Icon name="refresh" :size="18" :stroke="2" class="animate-spin-fast" />
        </span>
        <span class="text-xs font-medium text-gray-600">Comprobando…</span>
      </div>
    </Transition>
  </article>
</template>
