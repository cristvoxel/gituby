<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Switch from './Switch.vue'
import LinkCard from './LinkCard.vue'
import { useLibrary } from '@/stores/library'
import { closeSettings, settingsModalOpen } from '@/stores/ui'
import { exportBackup, importBackupFile } from '@/composables/useBackup'
import { saving } from '@/composables/useSaveRepos'
import { isMac, isTauri, plural } from '@/lib/utils'
import type { LinkItem } from '@/types'

const lib = useLibrary()

/* ───────── Secciones ───────── */
type Tab = 'data' | 'cards' | 'keys'
const TABS: { key: Tab; label: string; hint: string; icon: string }[] = [
  { key: 'data', label: 'Datos', hint: 'Copia de seguridad', icon: 'database' },
  { key: 'cards', label: 'Apariencia', hint: 'Qué se muestra', icon: 'layers' },
  { key: 'keys', label: 'Atajos', hint: 'Teclado', icon: 'command' },
]
const tab = ref<Tab>('data')
const tabIndex = computed(() => TABS.findIndex((t) => t.key === tab.value))
const current = computed(() => TABS[tabIndex.value])

watch(settingsModalOpen, (open) => {
  if (open) tab.value = 'data'
  else dragging.value = false
})

/* ───────── Datos ───────── */
const repoCount = computed(() => lib.links.value.length)
const colCount = computed(() => lib.collections.value.length)
const empty = computed(() => !repoCount.value && !colCount.value)

const exporting = ref(false)
const exported = ref(false)
let exportedTimer: ReturnType<typeof setTimeout> | undefined

async function doExport() {
  if (exporting.value || empty.value) return
  exporting.value = true
  const ok = await exportBackup()
  exporting.value = false
  if (ok) {
    exported.value = true
    clearTimeout(exportedTimer)
    exportedTimer = setTimeout(() => (exported.value = false), 2200)
  }
}

const fileEl = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
let dragDepth = 0

function chooseFile() {
  if (saving.value) return
  fileEl.value?.click()
}

async function startImport(file: File | undefined | null) {
  if (!file || saving.value) return
  closeSettings() // el avance se ve en el aviso inferior, con la biblioteca a la vista
  await importBackupFile(file)
}

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // permite elegir el mismo archivo otra vez
  void startImport(file)
}

function onDragEnter(e: DragEvent) {
  if (!e.dataTransfer?.types.includes('Files')) return
  dragDepth++
  dragging.value = true
}
function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) dragging.value = false
}
function onDrop(e: DragEvent) {
  dragDepth = 0
  dragging.value = false
  void startImport(e.dataTransfer?.files?.[0])
}

/* ───────── Tarjetas ───────── */
type CardKey = 'hideCollection' | 'hideTitle' | 'hideDescription' | 'hideTags'
const CARD_OPTIONS: { key: CardKey; title: string; hint: string }[] = [
  { key: 'hideCollection', title: 'Ocultar categoría', hint: 'Quita la etiqueta de la colección sobre la portada.' },
  { key: 'hideTitle', title: 'Ocultar nombre', hint: 'La ilustración crece y ocupa el espacio del nombre. Al pasar el cursor se ve en un globo.' },
  { key: 'hideDescription', title: 'Ocultar descripción', hint: 'Las tarjetas no muestran el texto descriptivo.' },
  { key: 'hideTags', title: 'Ocultar etiquetas', hint: 'Se ven más limpias. El filtro por etiquetas sigue funcionando igual.' },
]
function setCard(key: CardKey, value: boolean) {
  lib.cardPrefs.value = { ...lib.cardPrefs.value, [key]: value }
}

const sample: LinkItem = {
  id: 'settings-sample',
  url: 'https://github.com/usuario/mi-repositorio',
  title: 'Mi repositorio',
  description: 'Así se ve una tarjeta: descripción de dos líneas como máximo y etiquetas debajo.',
  tags: ['blender', 'addon', 'python'],
  collectionId: null,
  coverMode: 'auto',
  art: 'generic',
  favorite: false,
  createdAt: 0,
}

/* ───────── Atajos ───────── */
const MOD = isMac ? '⌘' : 'Ctrl'
interface Shortcut {
  label: string
  keys: string[]
}
const GROUPS: { title: string; items: Shortcut[] }[] = [
  {
    title: 'General',
    items: [
      { label: 'Buscar en la biblioteca', keys: [MOD, 'K'] },
      { label: 'Añadir un repositorio', keys: [MOD, 'N'] },
      { label: 'Buscar repositorios en GitHub', keys: [MOD, 'G'] },
      { label: 'Pegar un repositorio del portapapeles', keys: [MOD, 'V'] },
      { label: 'Mostrar u ocultar el panel lateral', keys: [MOD, 'B'] },
    ],
  },
  {
    title: 'Tarjetas',
    items: [
      { label: 'Abrir el repositorio en el navegador', keys: ['Enter'] },
      { label: 'Seleccionar una tarjeta', keys: ['Espacio'] },
      { label: 'Seleccionar con el ratón', keys: [MOD, 'Clic'] },
      { label: 'Seleccionar todas las visibles', keys: [MOD, 'A'] },
      { label: 'Quitar la selección', keys: ['Esc'] },
    ],
  },
  {
    title: 'Ventanas',
    items: [
      { label: 'Guardar o añadir', keys: [MOD, '↵'] },
      { label: 'Moverse entre resultados de GitHub', keys: ['↑', '↓'] },
      { label: 'Cerrar la ventana', keys: ['Esc'] },
    ],
  },
]

/* ───────── Teclado ───────── */
function onKey(e: KeyboardEvent) {
  if (!settingsModalOpen.value || e.key !== 'Escape') return
  e.preventDefault()
  closeSettings()
}
/* Versión instalada, al pie del menú */
const appVersion = ref('')
onMounted(async () => {
  if (!isTauri()) return
  try {
    appVersion.value = (await (await import('@tauri-apps/api/app')).getVersion()) || ''
  } catch {
    /* sin versión: simplemente no se muestra */
  }
})
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  clearTimeout(exportedTimer)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="settingsModalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6 backdrop-blur-[6px]"
        @mousedown.self="closeSettings"
      >
        <div
          class="modal-panel flex h-[min(600px,100%)] w-full max-w-[860px] overflow-hidden rounded-[28px] bg-card shadow-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Configuración"
        >
          <!-- Navegación -->
          <nav class="flex w-[220px] shrink-0 flex-col border-r border-line bg-side px-3.5 pb-4 pt-6">
            <div class="mb-5 flex items-center gap-3 px-2">
              <span class="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                <Icon name="settings" :size="20" :stroke="2" />
              </span>
              <h2 class="text-[18px] font-bold tracking-tight">Configuración</h2>
            </div>

            <div class="relative grid auto-rows-[52px] gap-1">
              <span
                class="absolute left-0 top-0 h-[52px] w-full rounded-xl bg-card shadow-card ring-1 ring-line transition-transform duration-400 ease-spring"
                :style="{ transform: `translateY(${tabIndex * 56}px)` }"
              />
              <button
                v-for="t in TABS"
                :key="t.key"
                type="button"
                class="focus-ring group relative flex items-center gap-3 rounded-xl px-3 text-left transition-colors"
                :class="tab === t.key ? 'text-fg' : 'text-gray-500 hover:text-fg'"
                @click="tab = t.key"
              >
                <Icon
                  :name="t.icon"
                  :size="18"
                  class="transition-all duration-300 ease-spring group-hover:scale-110"
                  :class="tab === t.key ? 'text-indigo-600' : ''"
                />
                <span class="min-w-0">
                  <span class="block text-[14.5px] font-semibold leading-tight">{{ t.label }}</span>
                  <span class="block truncate text-[12px] leading-tight text-gray-400">{{ t.hint }}</span>
                </span>
              </button>
            </div>

            <p v-if="appVersion" class="mt-auto px-3 pt-4 text-[12px] font-medium text-gray-400/80">Gituby v{{ appVersion }}</p>
          </nav>

          <!-- Contenido -->
          <section class="flex min-w-0 flex-1 flex-col">
            <header class="flex items-center gap-4 px-8 pb-4 pt-6">
              <div class="min-w-0 flex-1">
                <Transition name="tab-swap" mode="out-in">
                  <div :key="tab">
                    <h3 class="text-[22px] font-bold leading-tight tracking-tight">{{ current.label }}</h3>
                    <p class="text-[14.5px] text-gray-500">
                      <template v-if="tab === 'data'">Guarda o recupera toda tu biblioteca en un archivo.</template>
                      <template v-else-if="tab === 'cards'">Elige qué se ve en cada tarjeta. Solo cambia la apariencia.</template>
                      <template v-else>Todo lo que puedes hacer sin soltar el teclado.</template>
                    </p>
                  </div>
                </Transition>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                class="focus-ring grid size-10 shrink-0 place-items-center rounded-xl border border-line text-gray-500 transition-all duration-300 ease-spring hover:rotate-90 hover:bg-surface hover:text-fg active:scale-90"
                @click="closeSettings"
              >
                <Icon name="x" :size="18" />
              </button>
            </header>

            <div class="min-h-0 flex-1 overflow-y-auto border-t border-line px-8 py-6">
              <Transition name="tab-swap" mode="out-in">
                <!-- ───── Datos ───── -->
                <div v-if="tab === 'data'" key="data" class="space-y-5">
                  <div class="flex items-center gap-4 rounded-2xl border border-line bg-surface/60 p-4">
                    <div class="grid size-12 shrink-0 place-items-center rounded-xl bg-card text-indigo-600 shadow-card ring-1 ring-line">
                      <Icon name="file" :size="22" :stroke="1.9" />
                    </div>
                    <div class="min-w-0 flex-1">
                      <p class="text-[15px] font-semibold">Tu biblioteca ahora</p>
                      <p class="text-[13.5px] text-gray-500">
                        {{ plural(repoCount, 'repositorio', 'repositorios') }} ·
                        {{ plural(colCount, 'colección', 'colecciones') }}, con sus etiquetas.
                      </p>
                    </div>
                  </div>

                  <!-- Exportar -->
                  <div class="rounded-2xl border border-line p-5">
                    <h4 class="text-[15px] font-semibold">Exportar copia de seguridad</h4>
                    <p class="mt-1 text-[13.5px] leading-relaxed text-gray-500">
                      Crea un archivo JSON con todos los repositorios, cada uno dentro de su colección y con sus etiquetas. Se guarda
                      en tu carpeta de Descargas.
                    </p>
                    <button
                      type="button"
                      :disabled="exporting || empty"
                      class="focus-ring group mt-4 inline-flex h-11 items-center gap-2.5 rounded-xl px-5 text-[14.5px] font-semibold text-white shadow-[0_6px_16px_rgb(99_102_241/0.32)] transition-all duration-300 ease-out-expo hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0"
                      :class="exported ? 'bg-emerald-500' : 'bg-indigo-600 hover:bg-indigo-700'"
                      @click="doExport"
                    >
                      <Transition name="fade-swap" mode="out-in">
                        <Icon v-if="exporting" key="l" name="loader" :size="17" :stroke="2.4" class="animate-spin-fast" />
                        <Icon v-else-if="exported" key="c" name="check" :size="17" :stroke="2.8" class="animate-pop" />
                        <Icon
                          v-else
                          key="d"
                          name="download"
                          :size="17"
                          :stroke="2.2"
                          class="transition-transform duration-300 ease-spring group-hover:translate-y-0.5"
                        />
                      </Transition>
                      {{ exported ? 'Copia guardada' : exporting ? 'Guardando…' : 'Exportar copia' }}
                    </button>
                  </div>

                  <!-- Importar -->
                  <div class="rounded-2xl border border-line p-5">
                    <h4 class="text-[15px] font-semibold">Importar copia de seguridad</h4>
                    <p class="mt-1 text-[13.5px] leading-relaxed text-gray-500">
                      Se crean las colecciones y se añaden los repositorios. Lo que ya tienes (mismo enlace o misma colección) se
                      omite y se sigue con lo siguiente.
                    </p>

                    <button
                      type="button"
                      :disabled="saving"
                      class="focus-ring group relative mt-4 flex h-[132px] w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed text-center transition-all duration-300 ease-out-expo disabled:cursor-not-allowed disabled:opacity-50"
                      :class="
                        dragging
                          ? 'scale-[1.01] border-indigo-500 bg-indigo-50 text-indigo-700'
                          : 'border-gray-200 bg-surface/50 text-gray-500 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700'
                      "
                      @click="chooseFile"
                      @dragenter.prevent="onDragEnter"
                      @dragover.prevent
                      @dragleave.prevent="onDragLeave"
                      @drop.prevent="onDrop"
                    >
                      <span
                        class="grid size-11 place-items-center rounded-full bg-card shadow-card ring-1 ring-line transition-transform duration-500 ease-spring"
                        :class="dragging ? '-translate-y-1 scale-110' : 'group-hover:-translate-y-0.5'"
                      >
                        <Icon name="upload" :size="19" :stroke="2" class="text-indigo-600" />
                      </span>
                      <span class="text-[14.5px] font-semibold">
                        {{ dragging ? 'Suelta el archivo para importar' : 'Elige el archivo .json o arrástralo aquí' }}
                      </span>
                      <span class="text-[12.5px] text-gray-400">{{ saving ? 'Hay un guardado en curso…' : 'Copia exportada desde Gituby' }}</span>
                    </button>
                    <input ref="fileEl" type="file" accept=".json,application/json" class="hidden" @change="onPick" />
                  </div>
                </div>

                <!-- ───── Tarjetas ───── -->
                <div v-else-if="tab === 'cards'" key="cards" class="grid grid-cols-[1fr_250px] gap-6">
                  <div class="space-y-2.5">
                    <label
                      v-for="o in CARD_OPTIONS"
                      :key="o.key"
                      class="flex cursor-pointer items-center gap-4 rounded-2xl border border-line p-4 transition-colors hover:bg-surface/60"
                    >
                      <span class="min-w-0 flex-1">
                        <span class="block text-[15px] font-semibold">{{ o.title }}</span>
                        <span class="block text-[13px] leading-snug text-gray-500">{{ o.hint }}</span>
                      </span>
                      <Switch :model-value="lib.cardPrefs.value[o.key]" :aria-label="o.title" @update:model-value="setCard(o.key, $event)" />
                    </label>
                    <p class="px-1 pt-1 text-[12.5px] leading-snug text-gray-400">
                      Es solo visual: no se borra nada, y puedes volver a mostrarlo cuando quieras.
                    </p>
                  </div>

                  <div>
                    <p class="mb-2 text-sm font-semibold">Vista previa</p>
                    <div class="pointer-events-none rounded-2xl border border-line bg-surface/60 p-3">
                      <LinkCard :link="sample" preview />
                    </div>
                  </div>
                </div>

                <!-- ───── Atajos ───── -->
                <div v-else key="keys" class="space-y-6">
                  <div v-for="g in GROUPS" :key="g.title">
                    <p class="mb-2 text-[12px] font-semibold uppercase tracking-wider text-gray-400">{{ g.title }}</p>
                    <ul class="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                      <li
                        v-for="s in g.items"
                        :key="s.label"
                        class="flex items-center gap-4 px-4 py-2.5 transition-colors hover:bg-surface/60"
                      >
                        <span class="min-w-0 flex-1 text-[14.5px]">{{ s.label }}</span>
                        <span class="flex shrink-0 items-center gap-1.5">
                          <template v-for="(k, i) in s.keys" :key="k">
                            <span v-if="i" class="text-[12px] text-gray-300">+</span>
                            <kbd
                              class="grid h-7 min-w-7 place-items-center rounded-lg border border-line bg-surface px-2 font-sans text-[12.5px] font-medium text-gray-600 shadow-[0_1px_0_rgb(0_0_0/0.06)]"
                            >
                              {{ k }}
                            </kbd>
                          </template>
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>
              </Transition>
            </div>
          </section>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
