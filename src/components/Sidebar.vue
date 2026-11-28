<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import Icon from './Icon.vue'
import SourceIcon from './SourceIcon.vue'
import AnimatedNumber from './AnimatedNumber.vue'
import { useLibrary } from '@/stores/library'
import { openAdd, openCollectionEdit, openGithub, openOrganize, sidebarCollapsed as collapsed } from '@/stores/ui'
import { useContextMenu } from '@/composables/useContextMenu'
import { isMac } from '@/lib/utils'
import type { NavKey } from '@/types'
import appIcon from '@/assets/app-icon.png'

const { nav, counts, collections, setNav, addCollection, removeCollection, reorderCollection } = useLibrary()
const menu = useContextMenu()

/* ───────── Píldora deslizante que sigue a la vista activa ─────────
   Se mide con getBoundingClientRect respecto al contenedor interno (que es
   el que hace scroll), no con offsetTop: las listas tienen position:relative
   y offsetTop quedaba relativo a ellas, lo que descolocaba la píldora. */
const innerEl = ref<HTMLElement | null>(null)
const pill = ref({ y: 0, h: 0, visible: false })
const ready = ref(false)
const snapPill = ref(false) // la píldora reaparece directamente en su sitio, sin fundido ni viaje
const settling = ref(false) // tras soltar: la fila activa se pinta sola hasta que termina de acomodarse
let settleTimer: ReturnType<typeof setTimeout> | undefined
// La píldora solo se oculta si la vista activa es una colección (esas filas se mueven y se pintan solas
// mientras se arrastra). Si la activa es «Todos», «Favoritos»…, no se mueve y la píldora debe quedarse.
const pillHidden = computed(() => (drag.active || settling.value) && nav.value.startsWith('col:'))
let ro: ResizeObserver | undefined
let raf = 0

function measure() {
  const root = innerEl.value
  if (!root || drag.active) return
  const el = root.querySelector<HTMLElement>(`[data-nav="${nav.value}"]`)
  if (!el) {
    pill.value = { ...pill.value, visible: false }
    return
  }
  // Posición por layout (offsetTop), no por getBoundingClientRect: el rect incluye transform y
  // las animaciones de reordenar (FLIP) lo alteran; offsetTop las ignora y da el sitio real.
  let y = 0
  let node: HTMLElement | null = el
  while (node && node !== root) {
    y += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  if (node !== root) {
    const a = el.getBoundingClientRect()
    y = a.top - root.getBoundingClientRect().top
  }
  pill.value = { y, h: el.offsetHeight, visible: true }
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
watch([nav, () => collections.value.map((c) => c.id).join()], () => nextTick(measure))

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
  const col = draft.value.trim() ? addCollection(draft.value) : null
  adding.value = false
  // Si la lista ya llena el aside, la colección nueva queda al final: se lleva a la vista suavemente
  if (col) nextTick(() => navEl.value?.scrollTo({ top: navEl.value.scrollHeight, behavior: 'smooth' }))
}
function hideNow(el: Element) {
  ;(el as HTMLElement).style.display = 'none'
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
  { key: 'broken', label: 'Desincronizados', icon: 'unlink' },
]
function topCount(key: NavKey) {
  if (key === 'all') return counts.value.all
  if (key === 'favorites') return counts.value.favorites
  if (key === 'broken') return counts.value.broken
  return counts.value.unsorted
}


/* ───────── Reordenar colecciones arrastrando ─────────
   Con eventos de puntero (no el DnD nativo de HTML5, que en WebKitGTK es poco fiable).
   Un clic normal sigue siendo un clic: el arrastre empieza al mover más de 4 px. */
const listEl = ref<HTMLElement | null>(null)
const navEl = ref<HTMLElement | null>(null)
const drag = reactive({ active: false, id: '', dy: 0, from: 0, place: 0, h: 0 })

interface Slot {
  id: string
  top: number
  bottom: number
}
let press: { id: string; startY: number } | null = null
let slots: Slot[] = []
let from = 0
let place = 0
let startScroll = 0
let startPointerY = 0
let pointerY = 0
let suppressClick = false
let scrollRaf = 0

function onColDown(e: PointerEvent, id: string) {
  if (e.button !== 0 || e.pointerType === 'touch') return
  press = { id, startY: e.clientY }
  pointerY = e.clientY
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragUp)
  window.addEventListener('pointercancel', cancelDrag)
  window.addEventListener('blur', cancelDrag)
  window.addEventListener('keydown', onDragKey)
}
function removeDragListeners() {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragUp)
  window.removeEventListener('pointercancel', cancelDrag)
  window.removeEventListener('blur', cancelDrag)
  window.removeEventListener('keydown', onDragKey)
}

function startDrag() {
  const ul = listEl.value
  if (!ul || !press) return
  const base = ul.getBoundingClientRect().top
  slots = Array.from(ul.querySelectorAll<HTMLElement>('li[data-col]')).map((li) => {
    const r = li.getBoundingClientRect()
    return { id: li.dataset.col as string, top: r.top - base, bottom: r.bottom - base }
  })
  from = slots.findIndex((s) => s.id === press!.id)
  if (from < 0) return
  const gap = slots.length > 1 ? slots[1].top - slots[0].bottom : 0
  drag.h = slots[from].bottom - slots[from].top + gap
  drag.from = from
  startScroll = navEl.value?.scrollTop ?? 0
  startPointerY = press.startY
  clearTimeout(settleTimer)
  settling.value = false
  hideTip()
  adding.value = false
  drag.id = press.id
  drag.active = true
  document.body.classList.add('col-dragging')
  updateDrag()
  scrollRaf = requestAnimationFrame(autoScroll)
}

function updateDrag() {
  const ul = listEl.value
  if (!ul || !slots.length) return
  const scrolled = (navEl.value?.scrollTop ?? 0) - startScroll
  const first = slots[0]
  const last = slots[slots.length - 1]
  const me = slots[from]
  // La tarjeta sigue al puntero (también mientras la lista se desplaza) sin salirse de la lista.
  const raw = pointerY - startPointerY + scrolled
  drag.dy = Math.max(first.top - me.top, Math.min(last.bottom - me.bottom, raw))
  // Posición de inserción: cuántas colecciones tienen su centro por encima del puntero.
  const y = pointerY - ul.getBoundingClientRect().top
  let p = 0
  for (const s of slots) if ((s.top + s.bottom) / 2 < y) p++
  place = p
  drag.place = p
}

/** Cuánto se desplaza cada fila para abrir el hueco donde caerá la colección arrastrada. */
function shiftFor(i: number) {
  if (!drag.active || i === drag.from) return 0
  if (drag.from < drag.place) return i > drag.from && i < drag.place ? -drag.h : 0 // arrastra hacia abajo: suben
  return i >= drag.place && i < drag.from ? drag.h : 0 // arrastra hacia arriba: bajan
}

function autoScroll() {
  const nv = navEl.value
  if (!drag.active || !nv) return
  const r = nv.getBoundingClientRect()
  const edge = 44
  let v = 0
  if (pointerY < r.top + edge) v = -Math.ceil(((r.top + edge - pointerY) / edge) * 9)
  else if (pointerY > r.bottom - edge) v = Math.ceil(((pointerY - (r.bottom - edge)) / edge) * 9)
  if (v) {
    nv.scrollTop += v
    updateDrag()
  }
  scrollRaf = requestAnimationFrame(autoScroll)
}

function onDragMove(e: PointerEvent) {
  pointerY = e.clientY
  if (!drag.active) {
    if (!press || Math.abs(e.clientY - press.startY) < 4) return
    startDrag()
    return
  }
  updateDrag()
}

function endDrag() {
  cancelAnimationFrame(scrollRaf)
  removeDragListeners()
  document.body.classList.remove('col-dragging')
  drag.active = false
  drag.dy = 0
  press = null
}

async function onDragUp() {
  if (!drag.active) {
    endDrag()
    return
  }
  suppressClick = true // el clic que sigue al soltar no debe abrir la colección
  setTimeout(() => (suppressClick = false), 0)
  const id = drag.id
  const to = place > from ? place - 1 : place
  const changed = place !== from && place !== from + 1
  const lis = () => Array.from(listEl.value?.querySelectorAll<HTMLElement>('li[data-col]') ?? [])
  // La que flota se anima por su tarjeta (lleva el desplazamiento del puntero); las demás, por su fila.
  const target = (li: HTMLElement) =>
    li.dataset.col === id ? (li.querySelector<HTMLElement>('[data-card]') ?? li) : li
  const before = new Map(lis().map((li) => [li.dataset.col as string, target(li).getBoundingClientRect().top]))
  endDrag()
  if (changed) reorderCollection(id, to)
  settling.value = true
  await nextTick()
  measure() // la píldora ya queda en su sitio final (por layout), oculta mientras la fila se acomoda
  // FLIP: cada fila parte de donde estaba y se desliza a su lugar (la arrastrada, desde el puntero)
  for (const li of lis()) {
    const b = before.get(li.dataset.col as string)
    const el = target(li)
    if (b !== undefined) animateFrom(el, b - el.getBoundingClientRect().top)
  }
  // Cuando termina la animación, el cuadro pasa de la fila a la píldora en el mismo fotograma (se ven idénticos)
  settleTimer = setTimeout(() => {
    snapPill.value = true
    settling.value = false
    requestAnimationFrame(() => requestAnimationFrame(() => (snapPill.value = false)))
  }, 340)
}

/** Clases del cuadro de cada colección: la que flota, y la activa mientras la píldora está oculta. */
function rowClass(id: string) {
  const dragged = drag.id === id && (drag.active || settling.value)
  const activeRow = nav.value === `col:${id}` && (drag.active || settling.value)
  return [
    dragged ? 'z-30' : '',
    drag.active && drag.id === id ? 'bg-card shadow-pop ring-1 ring-inset ring-line' : '',
    activeRow && !(drag.active && drag.id === id) ? 'bg-card shadow-card ring-1 ring-inset ring-line' : '',
    activeRow && !drag.active && drag.id === id ? 'bg-card shadow-card ring-1 ring-inset ring-line' : '',
  ]
}

function animateFrom(el: HTMLElement, dy: number) {
  if (Math.abs(dy) < 1) return
  el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
    duration: 320,
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  })
}

function cancelDrag() {
  endDrag()
}
function onDragKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && drag.active) {
    e.stopPropagation()
    suppressClick = true
    setTimeout(() => (suppressClick = false), 0)
    endDrag()
  }
}
function onColClick(id: string) {
  if (suppressClick) return
  setNav(`col:${id}`)
}
onBeforeUnmount(() => {
  clearTimeout(settleTimer)
  removeDragListeners()
  cancelAnimationFrame(scrollRaf)
  document.body.classList.remove('col-dragging')
})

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
  if (drag.active) return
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
        <img :src="appIcon" alt="Gituby" class="size-full object-contain" />
      </div>
      <span
        class="ml-2 mt-1 overflow-hidden whitespace-nowrap text-[19px] font-semibold tracking-tight transition-opacity duration-300"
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
    <nav ref="navEl" class="-mr-3 mt-5 min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-3" @scroll.passive="hideTip">
      <div ref="innerEl" class="relative">
        <span
          class="pointer-events-none absolute inset-x-0 top-0 rounded-xl border border-line bg-card shadow-card"
          :class="[
            drag.active || settling
              ? '!transition-none'
              : snapPill
                ? '!transition-none'
                : ready
                  ? 'transition-[transform,height,opacity] duration-500 ease-spring'
                  : '',
            pill.visible && !pillHidden ? 'opacity-100' : 'opacity-0',
          ]"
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
                  item.key === 'unsorted' && counts.unsorted > 0 ? 'bg-indigo-600 font-semibold text-white' : '',
                  item.key === 'broken' && counts.broken > 0 ? 'bg-amber-500 font-semibold text-white' : '',
                  !(item.key === 'unsorted' && counts.unsorted > 0) && !(item.key === 'broken' && counts.broken > 0) ? 'text-gray-400' : '',
                ]"
              >
                <AnimatedNumber :value="topCount(item.key)" />
              </span>

              <!-- Con el aside minimizado, “Sin clasificar” avisa con un punto -->
              <span
                v-if="(item.key === 'unsorted' && counts.unsorted > 0) || (item.key === 'broken' && counts.broken > 0)"
                class="absolute right-2 top-2 size-2 rounded-full ring-2 ring-side transition-all duration-300 ease-spring"
                :class="[collapsed ? 'scale-100 opacity-100' : 'scale-0 opacity-0', item.key === 'broken' ? 'bg-amber-500' : 'bg-indigo-600']"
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
          <div class="flex items-center gap-0.5">
            <!-- Organizar: orden alfabético y colores de las colecciones -->
            <button
              type="button"
              aria-label="Organizar colecciones"
              title="Organizar colecciones"
              class="focus-ring group grid size-[22px] shrink-0 place-items-center rounded-md text-gray-400 transition-[background-color,color,opacity,scale] duration-200 ease-out hover:bg-gray-100 hover:text-fg active:scale-90"
              :class="collapsed ? 'pointer-events-none opacity-0' : 'opacity-100'"
              :tabindex="collapsed ? -1 : 0"
              @click="openOrganize"
            >
              <Icon name="sliders" :size="16" :stroke="2" />
            </button>
            <button
              type="button"
              aria-label="Nueva colección"
              class="focus-ring group grid size-[22px] shrink-0 place-items-center rounded-md text-gray-400 transition-[background-color,color,opacity,scale] duration-200 ease-out hover:bg-gray-100 hover:text-fg active:scale-90"
              :class="collapsed ? 'pointer-events-none opacity-0' : 'opacity-100'"
              :tabindex="collapsed ? -1 : 0"
              @click="startAdd"
            >
              <Icon name="plus" :size="16" :stroke="2" class="will-change-transform transition-transform duration-300 ease-spring group-hover:rotate-90" />
            </button>
          </div>
          <!-- Separador que reemplaza al título al minimizar -->
          <span
            class="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-line transition-opacity duration-300"
            :class="collapsed ? 'opacity-100 delay-200' : 'opacity-0'"
          />
        </div>

        <ul ref="listEl" class="relative mt-1.5 space-y-0.5">
          <li
            v-for="(c, i) in collections"
            :key="c.id"
            :data-col="c.id"
            class="relative"
            :class="drag.active ? 'transition-transform duration-300 ease-out-expo' : ''"
            :style="drag.active && drag.id !== c.id ? { transform: `translateY(${shiftFor(i)}px)` } : undefined"
          >
            <div
              data-card
              class="relative rounded-xl"
              :class="rowClass(c.id)"
              :style="drag.active && drag.id === c.id ? { transform: `translateY(${drag.dy}px)` } : undefined"
            >
            <button
              type="button"
              :data-nav="`col:${c.id}`"
              class="focus-ring group relative flex h-10 w-full items-center overflow-hidden whitespace-nowrap rounded-xl pl-[15px] pr-3 text-sm transition-colors duration-200"
              :class="nav === `col:${c.id}` ? 'font-medium text-fg' : 'text-gray-600 hover:text-fg'"
              @pointerdown="onColDown($event, c.id)"
              @click="onColClick(c.id)"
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
            </div>
          </li>

          <li v-if="!collapsed">
            <!-- Al salir, el campo desaparece al instante (sale del flujo): si no, durante un momento
                 conviven el campo y la colección nueva, sobra altura y aparece el scroll -->
            <Transition name="banner" :duration="{ enter: 400, leave: 0 }" @before-leave="hideNow">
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
