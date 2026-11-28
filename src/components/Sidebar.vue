<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import Icon from './Icon.vue'
import SourceIcon from './SourceIcon.vue'
import AnimatedNumber from './AnimatedNumber.vue'
import { useLibrary } from '@/stores/library'
import { openAdd, openCollectionEdit, openGithub, sidebarCollapsed as collapsed } from '@/stores/ui'
import { useContextMenu } from '@/composables/useContextMenu'
import { isMac } from '@/lib/utils'
import type { NavKey } from '@/types'
import appIcon from '@/assets/app-icon.png'

const { nav, counts, collections, setNav, addCollection, removeCollection } = useLibrary()
const menu = useContextMenu()

/* ───────── Píldora deslizante que sigue a la vista activa ─────────
   Se mide con getBoundingClientRect respecto al contenedor interno (que es
   el que hace scroll), no con offsetTop: las listas tienen position:relative
   y offsetTop quedaba relativo a ellas, lo que descolocaba la píldora. */
const innerEl = ref<HTMLElement | null>(null)
const pill = ref({ y: 0, h: 0, visible: false })
const ready = ref(false)
let ro: ResizeObserver | undefined
let raf = 0

function measure() {
  const root = innerEl.value
  if (!root) return
  const el = root.querySelector<HTMLElement>(`[data-nav="${nav.value}"]`)
  if (!el) {
    pill.value = { ...pill.value, visible: false }
    return
  }
  const a = el.getBoundingClientRect()
  const b = root.getBoundingClientRect()
  pill.value = { y: a.top - b.top, h: a.height, visible: true }
}
function scheduleMeasure() {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(measure)
}

onMounted(async () => {
  await nextTick()
  measure()
  requestAnimationFrame(() => (ready.value = true)) // sin “viaje” en el primer pintado
  if (innerEl.value) {
    ro = new ResizeObserver(scheduleMeasure) // altas/bajas de colecciones, aparición del input…
    ro.observe(innerEl.value)
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
})
watch([nav, () => collections.value.length], () => nextTick(measure))

/* ───────── Nueva colección ───────── */
const adding = ref(false)
const draft = ref('')
const draftInput = ref<HTMLInputElement | null>(null)

async function startAdd() {
  adding.value = true
  draft.value = ''
  await nextTick()
  draftInput.value?.focus()
}
function commitAdd() {
  if (!adding.value) return
  if (draft.value.trim()) addCollection(draft.value)
  adding.value = false
}
function cancelAdd() {
  adding.value = false
}

function openCollectionMenu(e: MouseEvent, id: string) {
  hideTip()
  menu.show(e, [
    { label: 'Editar colección', icon: 'pencil', onSelect: () => openCollectionEdit(id) },
    { separator: true },
    { label: 'Eliminar colección', icon: 'trash', danger: true, onSelect: () => removeCollection(id) },
  ])
}

const top: { key: NavKey; label: string; icon: string }[] = [
  { key: 'all', label: 'Todos', icon: 'layers' },
  { key: 'favorites', label: 'Favoritos', icon: 'star' },
  { key: 'unsorted', label: 'Sin clasificar', icon: 'inbox' },
]
function topCount(key: NavKey) {
  return key === 'all' ? counts.value.all : key === 'favorites' ? counts.value.favorites : counts.value.unsorted
}

/* ───────── Popup con el nombre (solo con el aside minimizado) ───────── */
interface TipData {
  label: string
  color?: string
  count?: number
  note?: string
  kbd?: string
}
const tip = reactive({ visible: false, glide: false, top: 0, left: 0, data: { label: '' } as TipData })

function showTip(e: Event, data: TipData, force = false) {
  if (!collapsed.value && !force) return
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  tip.glide = tip.visible // si ya estaba visible, se desliza al nuevo elemento
  tip.top = r.top + r.height / 2
  tip.left = r.right + 14
  tip.data = data
  tip.visible = true
}
function hideTip() {
  tip.visible = false
}
watch(collapsed, (c) => {
  hideTip()
  if (c) adding.value = false
})
</script>

<template>
  <aside
    class="relative flex h-full shrink-0 flex-col overflow-hidden border-r border-line bg-side px-3 pb-4 pt-5 transition-[width] duration-500 ease-out-expo"
    :class="collapsed ? 'w-[72px]' : 'w-[262px]'"
  >
    <!-- Marca -->
    <div class="flex items-center">
      <div class="size-10 shrink-0 overflow-hidden rounded-xl transition-transform duration-500 ease-spring hover:rotate-[-8deg] hover:scale-110">
        <img
            :src="appIcon"
            alt="Hangar"
            class="size-full object-contain"
          />
      </div>
      <span
        class="overflow-hidden whitespace-nowrap text-[19px] font-semibold tracking-tight transition-opacity duration-300 ml-2 mt-1"
        :class="collapsed ? 'opacity-0' : 'opacity-100 delay-150'"
      >
        Gituby
      </span>
    </div>

    <!-- Añadir + búsqueda en GitHub. Expandido: en la misma fila (el aside no crece).
         Colapsado: el segundo botón baja debajo del de añadir. -->
    <div class="mt-5 flex">
      <button
        type="button"
        class="focus-ring group flex h-11 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-ink text-sm font-medium text-white shadow-[0_8px_20px_-8px_rgb(15_17_23/0.7)] transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-ink-soft hover:shadow-[0_14px_26px_-10px_rgb(15_17_23/0.75)] active:translate-y-0 active:scale-[0.97] dark:bg-indigo-600 dark:shadow-[0_8px_20px_-8px_rgb(99_102_241/0.7)] dark:hover:bg-indigo-500"
        @click="openAdd"
        @mouseenter="showTip($event, { label: 'Añadir repositorio', kbd: isMac ? '⌘ N' : 'Ctrl N' })"
        @mouseleave="hideTip"
        @focus="showTip($event, { label: 'Añadir repositorio', kbd: isMac ? '⌘ N' : 'Ctrl N' })"
        @blur="hideTip"
      >
        <Icon name="plus" :size="16" :stroke="2.2" class="shrink-0 transition-transform duration-500 ease-spring group-hover:rotate-90" />
        <span
          class="overflow-hidden whitespace-nowrap text-left transition-[width,margin,opacity] duration-500 ease-out-expo"
          :class="collapsed ? 'ml-0 w-0 opacity-0' : 'ml-2 w-[128px] opacity-100'"
        >
          Añadir repositorio
        </span>
      </button>

      <button
        type="button"
        aria-label="Buscar en GitHub"
        :tabindex="collapsed ? -1 : 0"
        :inert="collapsed ? true : undefined"
        class="focus-ring group grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-card text-fg shadow-card transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-card-hover active:translate-y-0 active:scale-[0.95] h-11"
        :class="collapsed ? 'pointer-events-none ml-0 w-0 border-transparent opacity-0' : 'ml-2 w-11 opacity-100'"
        @click="openGithub"
      >
        <SourceIcon :size="19" class="transition-transform duration-500 ease-spring group-hover:-rotate-12 group-hover:scale-110" />
      </button>
    </div>

    <div
      class="grid transition-[grid-template-rows,margin,opacity] duration-500 ease-out-expo"
      :class="collapsed ? 'mt-1 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'"
      :inert="collapsed ? undefined : true"
    >
      <div class="-mx-1 min-h-0 overflow-hidden px-1 pb-2 pt-1">
        <button
          type="button"
          aria-label="Buscar en GitHub"
          :tabindex="collapsed ? 0 : -1"
          class="focus-ring group grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-card text-fg shadow-card transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-card-hover active:translate-y-0 active:scale-[0.95] h-11 w-full"
          @click="openGithub"
          @mouseenter="showTip($event, { label: 'Buscar en GitHub', kbd: isMac ? '⌘ G' : 'Ctrl G' })"
          @mouseleave="hideTip"
          @focus="showTip($event, { label: 'Buscar en GitHub', kbd: isMac ? '⌘ G' : 'Ctrl G' })"
          @blur="hideTip"
        >
          <SourceIcon :size="19" class="transition-transform duration-500 ease-spring group-hover:-rotate-12 group-hover:scale-110" />
        </button>
      </div>
    </div>

    <!-- Navegación: el scroll queda pegado al borde del aside (-mr / pr compensan el padding) -->
    <nav class="-mr-3 mt-5 min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-3" @scroll.passive="hideTip">
      <div ref="innerEl" class="relative">
        <span
          class="pointer-events-none absolute inset-x-0 top-0 rounded-xl border border-line bg-card shadow-card"
          :class="[ready ? 'transition-[transform,height,opacity] duration-500 ease-spring' : '', pill.visible ? 'opacity-100' : 'opacity-0']"
          :style="{ transform: `translateY(${pill.y}px)`, height: pill.h + 'px' }"
        />

        <ul class="space-y-0.5">
          <li v-for="item in top" :key="item.key">
            <button
              type="button"
              :data-nav="item.key"
              class="focus-ring group relative flex h-10 w-full items-center overflow-hidden whitespace-nowrap rounded-xl pl-[15px] pr-3 text-sm transition-colors duration-200"
              :class="nav === item.key ? 'font-medium text-fg' : 'text-gray-600 hover:text-fg'"
              @click="setNav(item.key)"
              @mouseenter="showTip($event, { label: item.label, count: topCount(item.key) })"
              @mouseleave="hideTip"
              @focus="showTip($event, { label: item.label, count: topCount(item.key) })"
              @blur="hideTip"
            >
              <Icon
                :name="item.icon"
                :size="17"
                class="shrink-0 transition-transform duration-300 ease-spring group-hover:scale-110"
              />
              <span class="ml-3 flex-1 text-left transition-opacity duration-300" :class="collapsed ? 'opacity-0' : 'opacity-100'">
                {{ item.label }}
              </span>
              <!-- Misma caja de 22px para todos los contadores: el número queda siempre en el mismo eje,
                   con o sin el badge de “Sin clasificar”. -->
              <span
                class="grid h-[22px] min-w-[22px] shrink-0 place-items-center rounded-full px-1.5 text-xs transition-[opacity,background-color,color] duration-300"
                :class="[
                  collapsed ? 'opacity-0' : 'opacity-100',
                  item.key === 'unsorted' && counts.unsorted > 0 ? 'bg-indigo-600 font-semibold text-white' : 'text-gray-400',
                ]"
              >
                <AnimatedNumber :value="topCount(item.key)" />
              </span>

              <!-- Con el aside minimizado, “Sin clasificar” avisa con un punto -->
              <span
                v-if="item.key === 'unsorted' && counts.unsorted > 0"
                class="absolute right-2 top-2 size-2 rounded-full bg-indigo-600 ring-2 ring-side transition-all duration-300 ease-spring"
                :class="collapsed ? 'scale-100 opacity-100' : 'scale-0 opacity-0'"
              />
            </button>
          </li>
        </ul>

        <div class="relative mt-6 flex h-6 items-center justify-between pl-3 pr-3">
          <span
            class="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400 transition-opacity duration-300"
            :class="collapsed ? 'opacity-0' : 'opacity-100'"
          >
            Colecciones
          </span>
          <button
            type="button"
            aria-label="Nueva colección"
            class="focus-ring grid size-[22px] shrink-0 place-items-center rounded-md text-gray-400 transition-all duration-300 ease-spring hover:rotate-90 hover:bg-gray-100 hover:text-fg active:scale-90"
            :class="collapsed ? 'pointer-events-none opacity-0' : 'opacity-100'"
            :tabindex="collapsed ? -1 : 0"
            @click="startAdd"
          >
            <Icon name="plus" :size="15" :stroke="2" />
          </button>
          <!-- Separador que reemplaza al título al minimizar -->
          <span
            class="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-line transition-opacity duration-300"
            :class="collapsed ? 'opacity-100 delay-200' : 'opacity-0'"
          />
        </div>

        <ul class="mt-1.5 space-y-0.5">
          <li v-for="c in collections" :key="c.id">
            <button
              type="button"
              :data-nav="`col:${c.id}`"
              class="focus-ring group relative flex h-10 w-full items-center overflow-hidden whitespace-nowrap rounded-xl pl-[15px] pr-3 text-sm transition-colors duration-200"
              :class="nav === `col:${c.id}` ? 'font-medium text-fg' : 'text-gray-600 hover:text-fg'"
              @click="setNav(`col:${c.id}`)"
              @contextmenu="openCollectionMenu($event, c.id)"
              @mouseenter="showTip($event, { label: c.name, color: c.color, count: counts.byCollection[c.id] ?? 0 })"
              @mouseleave="hideTip"
              @focus="showTip($event, { label: c.name, color: c.color, count: counts.byCollection[c.id] ?? 0 })"
              @blur="hideTip"
            >
              <span class="grid size-[17px] shrink-0 place-items-center">
                <span
                  class="size-2.5 rounded-[3px] transition-transform duration-300 ease-spring group-hover:scale-125 group-hover:rotate-12"
                  :style="{ background: c.color }"
                />
              </span>
              <span class="ml-3 flex-1 truncate text-left transition-opacity duration-300" :class="collapsed ? 'opacity-0' : 'opacity-100'">
                {{ c.name }}
              </span>
              <span
                class="grid h-[22px] min-w-[22px] shrink-0 place-items-center px-1.5 text-xs text-gray-400 transition-opacity duration-300"
                :class="collapsed ? 'opacity-0' : 'opacity-100'"
              >
                <AnimatedNumber :value="counts.byCollection[c.id] ?? 0" />
              </span>
            </button>
          </li>

          <li v-if="!collapsed">
            <Transition name="banner">
              <div v-if="adding" class="px-1 pt-1">
                <input
                  ref="draftInput"
                  v-model="draft"
                  maxlength="28"
                  placeholder="Nombre de la colección"
                  class="h-10 w-full rounded-xl border border-indigo-300 bg-card px-3 text-sm outline-none ring-4 ring-indigo-500/10 placeholder:text-gray-400"
                  @keydown.enter.prevent="commitAdd"
                  @keydown.esc.stop="cancelAdd"
                  @blur="commitAdd"
                />
              </div>
            </Transition>
          </li>
        </ul>
      </div>
    </nav>


  <!-- Popup flotante: se desliza de un elemento al siguiente -->
  <Teleport to="body">
    <div
      class="pointer-events-none fixed z-[90] origin-left -translate-y-1/2 transition-[opacity,translate,scale] duration-200 ease-out-expo"
      :class="tip.visible ? 'translate-x-0 scale-100 opacity-100' : '-translate-x-2 scale-90 opacity-0'"
      :style="{
        top: tip.top + 'px',
        left: tip.left + 'px',
        transitionProperty: tip.glide ? 'top, opacity, translate, scale' : 'opacity, translate, scale',
        transitionDuration: tip.glide ? '260ms' : '200ms',
      }"
      role="tooltip"
    >
      <div class="relative flex items-center gap-2.5 whitespace-nowrap rounded-xl bg-ink px-3 py-2 text-white shadow-pop dark:bg-[#2a2e3b]">
        <span class="absolute -left-1 top-1/2 size-2.5 -translate-y-1/2 rotate-45 rounded-[2px] bg-ink dark:bg-[#2a2e3b]" />
        <span v-if="tip.data.color" class="size-2.5 shrink-0 rounded-[3px]" :style="{ background: tip.data.color }" />
        <div class="relative">
          <p class="text-[13px] font-medium leading-tight">{{ tip.data.label }}</p>
          <p v-if="tip.data.note" class="mt-0.5 text-xs leading-tight text-white/60">{{ tip.data.note }}</p>
        </div>
        <span
          v-if="tip.data.count !== undefined"
          class="relative rounded-md bg-white/15 px-1.5 py-0.5 text-xs font-medium tabular-nums"
        >
          {{ tip.data.count }}
        </span>
        <kbd v-if="tip.data.kbd" class="relative rounded-md bg-white/15 px-1.5 py-0.5 font-sans text-[11px]">{{ tip.data.kbd }}</kbd>
      </div>
    </div>
  </Teleport>
  </aside>

</template>
