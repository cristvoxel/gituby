<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import ColorPicker from './ColorPicker.vue'
import { useLibrary } from '@/stores/library'
import { closeOrganize, organizeModalOpen } from '@/stores/ui'
import { COLLECTION_COLORS } from '@/lib/seed'
import { gradientShades, newSeed, randomColors, recentColors, rememberColors } from '@/lib/colors'
import { isMac } from '@/lib/utils'

/**
 * Organizar colecciones: ordenar A–Z / Z–A y repintar los cuadros de color
 * (con un degradado de un color base, al azar o sin cambios). Nada se aplica hasta pulsar «Aplicar»:
 * la vista previa de la derecha muestra exactamente el resultado.
 */
const lib = useLibrary()

type SortMode = 'keep' | 'az' | 'za'
type ColorMode = 'keep' | 'gradient' | 'random'

const sortMode = ref<SortMode>('keep')
const colorMode = ref<ColorMode>('keep')
const base = ref('#6366f1')
const seed = ref(newSeed())

const SORTS: { key: SortMode; label: string }[] = [
  { key: 'keep', label: 'Sin cambios' },
  { key: 'az', label: 'A → Z' },
  { key: 'za', label: 'Z → A' },
]
const COLORS: { key: ColorMode; label: string }[] = [
  { key: 'keep', label: 'Sin cambios' },
  { key: 'gradient', label: 'Degradado' },
  { key: 'random', label: 'Aleatorio' },
]

watch(organizeModalOpen, (open) => {
  if (!open) return
  sortMode.value = 'keep'
  colorMode.value = 'keep'
  seed.value = newSeed()
  base.value = recentColors.value[0] ?? '#6366f1'
})

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true })

/** Colecciones en el orden que tendrán al aplicar */
const ordered = computed(() => {
  const list = [...lib.collections.value]
  if (sortMode.value === 'az') list.sort(byName)
  else if (sortMode.value === 'za') list.sort((a, b) => byName(b, a))
  return list
})

/** Un color por colección (de arriba abajo), o null si se conservan los actuales */
const palette = computed<string[] | null>(() => {
  if (colorMode.value === 'gradient') return gradientShades(base.value, ordered.value.length)
  if (colorMode.value === 'random') return randomColors(ordered.value.length, seed.value)
  return null
})

const rows = computed(() =>
  ordered.value.map((c, i) => ({
    id: c.id,
    name: c.name,
    color: palette.value?.[i] ?? c.color,
    count: lib.counts.value.byCollection[c.id] ?? 0,
  })),
)

/** Escala de ejemplo de 6 tonos: se ve el degradado completo aunque haya pocas colecciones */
const ramp = computed(() => {
  if (colorMode.value === 'gradient') return gradientShades(base.value, 6)
  if (colorMode.value === 'random') return randomColors(6, seed.value)
  return null
})

const orderChanged = computed(() => ordered.value.some((c, i) => c.id !== lib.collections.value[i]?.id))
const hasChanges = computed(() => orderChanged.value || colorMode.value !== 'keep')

function apply() {
  if (!hasChanges.value) return
  const colors = palette.value ? Object.fromEntries(ordered.value.map((c, i) => [c.id, palette.value![i]])) : null
  lib.applyCollectionLayout(
    ordered.value.map((c) => c.id),
    colors,
  )
  if (colorMode.value === 'gradient') rememberColors(base.value)
  closeOrganize()
}

function onKey(e: KeyboardEvent) {
  if (!organizeModalOpen.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeOrganize()
  } else if (e.key === 'Enter' && (isMac ? e.metaKey : e.ctrlKey)) {
    e.preventDefault()
    apply()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="organizeModalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6 backdrop-blur-[6px]"
        @mousedown.self="closeOrganize"
      >
        <div
          class="modal-panel flex max-h-full w-full max-w-[640px] flex-col overflow-hidden rounded-[28px] bg-card shadow-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Organizar colecciones"
        >
          <header class="flex items-center gap-4 px-6 pb-4 pt-5">
            <span class="grid size-11 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Icon name="sliders" :size="20" :stroke="2" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="text-[20px] font-bold leading-tight tracking-tight">Organizar colecciones</h2>
              <p class="text-[14px] text-gray-500">Cambia su orden y repinta sus colores de una vez.</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              class="focus-ring grid size-10 place-items-center rounded-xl border border-line text-gray-500 transition-all duration-300 ease-spring hover:rotate-90 hover:bg-surface hover:text-fg active:scale-90"
              @click="closeOrganize"
            >
              <Icon name="x" :size="18" />
            </button>
          </header>

          <div class="min-h-0 flex-1 overflow-y-auto border-t border-line px-6 py-5">
            <div class="grid grid-cols-[300px_minmax(0,1fr)] gap-6">
              <!-- Controles -->
              <div class="min-w-0 space-y-6">
                <section>
                  <h3 class="mb-2 text-sm font-semibold">Orden alfabético</h3>
                  <div class="relative grid grid-cols-3 rounded-xl border border-line bg-surface p-1">
                    <span
                      class="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-lg bg-card shadow-card transition-transform duration-500 ease-spring"
                      :style="{ transform: `translateX(${SORTS.findIndex((s) => s.key === sortMode) * 100}%)` }"
                    />
                    <button
                      v-for="s in SORTS"
                      :key="s.key"
                      type="button"
                      class="focus-ring relative h-8 rounded-lg text-[13px] font-medium transition-colors duration-200"
                      :class="sortMode === s.key ? 'text-fg' : 'text-gray-500 hover:text-fg'"
                      @click="sortMode = s.key"
                    >
                      {{ s.label }}
                    </button>
                  </div>
                </section>

                <section>
                  <h3 class="mb-2 text-sm font-semibold">Colores</h3>
                  <div class="relative grid grid-cols-3 rounded-xl border border-line bg-surface p-1">
                    <span
                      class="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-lg bg-card shadow-card transition-transform duration-500 ease-spring"
                      :style="{ transform: `translateX(${COLORS.findIndex((s) => s.key === colorMode) * 100}%)` }"
                    />
                    <button
                      v-for="s in COLORS"
                      :key="s.key"
                      type="button"
                      class="focus-ring relative h-8 rounded-lg text-[13px] font-medium transition-colors duration-200"
                      :class="colorMode === s.key ? 'text-fg' : 'text-gray-500 hover:text-fg'"
                      @click="colorMode = s.key"
                    >
                      {{ s.label }}
                    </button>
                  </div>

                  <Transition name="fade" mode="out-in">
                    <p v-if="colorMode === 'keep'" key="keep" class="mt-3 text-[13px] leading-snug text-gray-500">
                      Cada colección conserva su color actual.
                    </p>

                    <div v-else-if="colorMode === 'gradient'" key="gradient" class="mt-3">
                      <p class="mb-2.5 text-[13px] leading-snug text-gray-500">
                        Elige un color: las colecciones se pintan de más claro (arriba) a más oscuro (abajo).
                      </p>
                      <ColorPicker v-model="base" :palette="COLLECTION_COLORS" :recent="recentColors" />
                    </div>

                    <div v-else key="random" class="mt-3">
                      <p class="mb-2.5 text-[13px] leading-snug text-gray-500">Cada colección recibe un color distinto al azar.</p>
                      <button
                        type="button"
                        class="focus-ring group flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-[13.5px] font-medium transition-all duration-300 ease-out-expo hover:bg-surface active:scale-95"
                        @click="seed = newSeed()"
                      >
                        <Icon name="shuffle" :size="16" class="will-change-transform transition-transform duration-500 ease-spring group-hover:scale-110" />
                        Mezclar de nuevo
                      </button>
                    </div>
                  </Transition>
                </section>
              </div>

              <!-- Vista previa -->
              <div class="min-w-0">
                <p class="mb-2 text-sm font-semibold">Vista previa</p>

                <!-- Escala de 6 tonos: el degradado completo se ve aunque haya pocas colecciones -->
                <div class="mb-3 grid transition-[grid-template-rows,opacity] duration-500 ease-out-expo" :class="ramp ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'">
                  <div class="min-h-0 overflow-hidden">
                    <div class="flex h-8 overflow-hidden rounded-lg ring-1 ring-inset ring-black/10">
                      <span
                        v-for="(c, i) in ramp ?? []"
                        :key="i"
                        class="flex-1 transition-[background-color] duration-500"
                        :style="{ backgroundColor: c }"
                      />
                    </div>
                  </div>
                </div>

                <div class="max-h-[340px] overflow-y-auto rounded-2xl border border-line bg-surface/60 p-2">
                  <TransitionGroup v-if="rows.length" name="prev" tag="ul" class="relative space-y-1">
                    <li
                      v-for="r in rows"
                      :key="r.id"
                      class="flex h-10 items-center gap-3 rounded-xl border border-line bg-card px-3 text-sm shadow-card"
                    >
                      <span class="grid size-[17px] shrink-0 place-items-center">
                        <span class="size-2.5 rounded-[3px] transition-[background-color] duration-500" :style="{ backgroundColor: r.color }" />
                      </span>
                      <span class="flex-1 truncate">{{ r.name }}</span>
                      <span class="text-xs tabular-nums text-gray-400">{{ r.count }}</span>
                    </li>
                  </TransitionGroup>
                  <p v-else class="px-3 py-8 text-center text-[13px] text-gray-500">Aún no tienes colecciones. Crea una con el botón «+» del aside.</p>
                </div>
              </div>
            </div>
          </div>

          <footer class="flex items-center justify-end gap-3 border-t border-line px-6 py-3.5">
            <button
              type="button"
              class="focus-ring h-11 rounded-xl border border-line px-5 text-[14.5px] font-medium transition-all duration-300 hover:bg-surface active:scale-95"
              @click="closeOrganize"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="!hasChanges"
              class="focus-ring group flex h-11 items-center gap-2.5 rounded-xl bg-indigo-600 pl-4 pr-3 text-[14.5px] font-medium text-white shadow-[0_8px_20px_-6px_rgb(79_70_229/0.6)] transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-indigo-500 hover:shadow-[0_14px_26px_-8px_rgb(79_70_229/0.65)] active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
              @click="apply"
            >
              <Icon name="check" :size="17" :stroke="2.4" class="transition-transform duration-500 ease-spring group-hover:scale-125" />
              Aplicar
              <kbd class="rounded-md bg-white/20 px-1.5 py-0.5 font-sans text-xs">{{ isMac ? '⌘ ↵' : 'Ctrl ↵' }}</kbd>
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
