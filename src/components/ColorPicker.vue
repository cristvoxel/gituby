<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { hexToHsv, hsvToHex, normalizeHex, MAX_RECENT } from '@/lib/colors'

/**
 * Selector de color propio y compacto: cuadro de saturación/brillo, barra de tono,
 * paleta y, en la última fila, colores recientes junto al campo hex.
 */
const props = defineProps<{
  modelValue: string
  palette: string[]
  recent: string[]
}>()
const emit = defineEmits<{ 'update:modelValue': [hex: string] }>()

const hsv = reactive(hexToHsv(props.modelValue))
const hex = computed(() => hsvToHex(hsv))
const dragging = ref<'sv' | 'hue' | null>(null)
const hueBar = ref<HTMLElement | null>(null)
let lastEmitted = normalizeHex(props.modelValue) ?? hex.value

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))

function commit() {
  lastEmitted = hex.value
  emit('update:modelValue', hex.value)
}

/** Elige un color exacto (paleta, recientes, anterior, hex escrito) */
function choose(color: string) {
  const n = normalizeHex(color)
  if (!n) return
  Object.assign(hsv, hexToHsv(n))
  lastEmitted = n
  emit('update:modelValue', n)
}

// Cambios que vienen de fuera (p. ej. al reabrir el modal)
watch(
  () => props.modelValue,
  (v) => {
    const n = normalizeHex(v)
    if (n && n !== lastEmitted && n !== hex.value) Object.assign(hsv, hexToHsv(n))
  },
)

/* ───────── Cuadro saturación / brillo ───────── */
function svFrom(e: PointerEvent, el: HTMLElement) {
  const r = el.getBoundingClientRect()
  hsv.s = clamp((e.clientX - r.left) / r.width)
  hsv.v = 1 - clamp((e.clientY - r.top) / r.height)
  commit()
}
function onSvDown(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  dragging.value = 'sv'
  svFrom(e, el)
  el.focus()
}
function onSvMove(e: PointerEvent) {
  if (dragging.value === 'sv') svFrom(e, e.currentTarget as HTMLElement)
}
function onSvKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 0.1 : 0.02
  if (e.key === 'ArrowLeft') hsv.s = clamp(hsv.s - step)
  else if (e.key === 'ArrowRight') hsv.s = clamp(hsv.s + step)
  else if (e.key === 'ArrowUp') hsv.v = clamp(hsv.v + step)
  else if (e.key === 'ArrowDown') hsv.v = clamp(hsv.v - step)
  else return
  e.preventDefault()
  commit()
}

/* ───────── Barra de tono ───────── */
function hueFrom(e: PointerEvent) {
  const bar = hueBar.value
  if (!bar) return
  const r = bar.getBoundingClientRect()
  hsv.h = clamp((e.clientX - r.left) / r.width) * 359.99
  commit()
}
function onHueDown(e: PointerEvent) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  dragging.value = 'hue'
  hueFrom(e)
  ;(e.currentTarget as HTMLElement).focus()
}
function onHueMove(e: PointerEvent) {
  if (dragging.value === 'hue') hueFrom(e)
}
function onHueKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 10 : 2
  if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') hsv.h = clamp(hsv.h - step, 0, 359.99)
  else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') hsv.h = clamp(hsv.h + step, 0, 359.99)
  else return
  e.preventDefault()
  commit()
}

function onUp(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId)
  dragging.value = null
}

/* ───────── Campo hex ───────── */
const hexText = ref(hex.value.slice(1).toUpperCase())
const hexFocused = ref(false)
watch(hex, (v) => {
  if (!hexFocused.value) hexText.value = v.slice(1).toUpperCase()
})
function onHexInput(e: Event) {
  const clean = (e.target as HTMLInputElement).value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase()
  hexText.value = clean
  if (clean.length === 3 || clean.length === 6) choose(clean)
}
function onHexBlur() {
  hexFocused.value = false
  hexText.value = hex.value.slice(1).toUpperCase()
}

const same = (a: string, b: string) => normalizeHex(a) === normalizeHex(b)
const slots = computed(() => Array.from({ length: MAX_RECENT }, (_, i) => props.recent[i] ?? null))
</script>

<template>
  <div class="select-none space-y-3">
    <!-- Saturación y brillo -->
    <div
      class="relative h-28 w-full cursor-crosshair touch-none overflow-hidden rounded-xl outline-none ring-1 ring-inset ring-black/10 focus-visible:ring-2 focus-visible:ring-indigo-500"
      :style="{ backgroundColor: `hsl(${hsv.h} 100% 50%)` }"
      role="slider"
      tabindex="0"
      aria-label="Saturación y brillo"
      @pointerdown="onSvDown"
      @pointermove="onSvMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @keydown="onSvKey"
    >
      <div class="pointer-events-none absolute inset-0" style="background-image: linear-gradient(to right, #fff, rgb(255 255 255 / 0))" />
      <div class="pointer-events-none absolute inset-0" style="background-image: linear-gradient(to top, #000, rgb(0 0 0 / 0))" />
      <span
        class="pointer-events-none absolute size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.25),0_3px_10px_rgb(0_0_0/0.4)]"
        :class="dragging === 'sv' ? 'scale-125 transition-[scale] duration-150' : 'transition-[left,top,scale] duration-500 ease-spring'"
        :style="{ left: hsv.s * 100 + '%', top: (1 - hsv.v) * 100 + '%', backgroundColor: hex }"
      />
    </div>

    <!-- Tono -->
    <div
      class="flex h-6 cursor-pointer touch-none items-center rounded-full px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      role="slider"
      tabindex="0"
      aria-label="Tono"
      @pointerdown="onHueDown"
      @pointermove="onHueMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @keydown="onHueKey"
    >
      <div
        ref="hueBar"
        class="relative h-3 w-full rounded-full ring-1 ring-inset ring-black/10"
        style="background-image: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
      >
        <span
          class="pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.25),0_3px_10px_rgb(0_0_0/0.35)]"
          :class="dragging === 'hue' ? 'scale-110 transition-[scale] duration-150' : 'transition-[left,scale] duration-500 ease-spring'"
          :style="{ left: (hsv.h / 359.99) * 100 + '%', backgroundColor: `hsl(${hsv.h} 100% 50%)` }"
        />
      </div>
    </div>

    <!-- Paleta: 7 columnas de 28 px que llenan el ancho -->
    <div>
      <p class="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Paleta</p>
      <div class="grid grid-cols-[repeat(7,28px)] justify-between gap-y-2">
        <button
          v-for="c in palette"
          :key="c"
          type="button"
          :title="c"
          class="focus-ring size-7 rounded-lg transition-all duration-300 ease-spring hover:-translate-y-0.5 hover:scale-110 active:scale-90"
          :class="same(modelValue, c) ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-card' : ''"
          :style="{ backgroundColor: c }"
          @click="choose(c)"
        />
      </div>
    </div>

    <!-- Recientes (los colores que cambias se guardan aquí) y el campo hex -->
    <div>
      <p class="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-gray-400">Recientes</p>
      <div class="grid grid-cols-[repeat(7,28px)] justify-between gap-y-2">
        <template v-for="(c, i) in slots" :key="i">
          <button
            v-if="c"
            type="button"
            :title="c"
            class="focus-ring size-7 animate-pop rounded-lg transition-all duration-300 ease-spring hover:-translate-y-0.5 hover:scale-110 active:scale-90"
            :class="same(modelValue, c) ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-card' : ''"
            :style="{ backgroundColor: c }"
            @click="choose(c)"
          />
          <span v-else class="size-7 rounded-lg border border-dashed border-gray-300" />
        </template>

        <label
          class="col-span-3 flex items-center rounded-lg border border-line bg-card pl-2.5 pr-1.5 transition-all duration-300 ease-out-expo hover:border-gray-300 focus-within:border-indigo-500 focus-within:shadow-[0_0_0_3px_rgb(99_102_241/0.14)]"
        >
          <span class="text-[12px] text-gray-400">#</span>
          <input
            :value="hexText"
            type="text"
            maxlength="7"
            spellcheck="false"
            autocomplete="off"
            aria-label="Código hexadecimal"
            class="h-full w-full min-w-0 bg-transparent pl-1 text-[12.5px] uppercase tracking-wide outline-none"
            @focus="hexFocused = true"
            @input="onHexInput"
            @blur="onHexBlur"
          />
        </label>
      </div>
    </div>
  </div>
</template>
