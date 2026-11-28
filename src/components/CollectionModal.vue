<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import Icon from './Icon.vue'
import ColorPicker from './ColorPicker.vue'
import CoverArt from './CoverArt.vue'
import { useLibrary } from '@/stores/library'
import { closeCollectionModal, collectionModalOpen, editingCollectionId } from '@/stores/ui'
import { COLLECTION_COLORS } from '@/lib/seed'
import { recentColors, rememberColors } from '@/lib/colors'
import { isMac, normalizeText } from '@/lib/utils'

const MAX_NAME = 28
const lib = useLibrary()

const name = ref('')
const color = ref('#6366f1')
const original = reactive({ name: '', color: '#6366f1' })
const shake = ref(false)
const nameEl = ref<HTMLInputElement | null>(null)

const count = computed(() => (editingCollectionId.value ? (lib.counts.value.byCollection[editingCollectionId.value] ?? 0) : 0))
const nameTaken = computed(() =>
  lib.collections.value.some((c) => c.id !== editingCollectionId.value && normalizeText(c.name) === normalizeText(name.value)),
)
const invalid = computed(() => !name.value.trim() || nameTaken.value)
const changed = computed(() => name.value.trim() !== original.name || color.value !== original.color)

watch(collectionModalOpen, async (open) => {
  if (!open) return
  const c = editingCollectionId.value ? lib.collectionById(editingCollectionId.value) : null
  if (!c) {
    closeCollectionModal()
    return
  }
  name.value = c.name
  color.value = c.color
  original.name = c.name
  original.color = c.color
  await nextTick()
  setTimeout(() => {
    nameEl.value?.focus()
    nameEl.value?.select()
  }, 140)
})

function save() {
  const id = editingCollectionId.value
  if (!id) return
  if (invalid.value) {
    shake.value = true
    setTimeout(() => (shake.value = false), 500)
    nameEl.value?.focus()
    return
  }
  if (!changed.value) return closeCollectionModal()
  if (!lib.updateCollection(id, { name: name.value, color: color.value })) {
    shake.value = true
    setTimeout(() => (shake.value = false), 500)
    return
  }
  // Se recuerdan el color anterior y el nuevo para tenerlos a mano la próxima vez
  if (color.value !== original.color) rememberColors(original.color, color.value)
  closeCollectionModal()
}

function onKey(e: KeyboardEvent) {
  if (!collectionModalOpen.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeCollectionModal()
  } else if (e.key === 'Enter' && (isMac ? e.metaKey : e.ctrlKey)) {
    e.preventDefault()
    save()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="collectionModalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6 backdrop-blur-[6px]"
        @mousedown.self="closeCollectionModal"
      >
        <div
          class="modal-panel flex max-h-full w-full max-w-[540px] flex-col overflow-hidden rounded-[28px] bg-card shadow-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Editar colección"
        >
          <header class="flex items-center gap-4 px-6 pb-4 pt-5">
            <span class="grid size-11 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Icon name="pencil" :size="20" :stroke="2" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="text-[20px] font-bold leading-tight tracking-tight">Editar colección</h2>
              <p class="text-[14px] text-gray-500">Cambia su nombre y su color.</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              class="focus-ring grid size-10 place-items-center rounded-xl border border-line text-gray-500 transition-all duration-300 ease-spring hover:rotate-90 hover:bg-surface hover:text-fg active:scale-90"
              @click="closeCollectionModal"
            >
              <Icon name="x" :size="18" />
            </button>
          </header>

          <div class="min-h-0 flex-1 overflow-y-auto border-t border-line px-6 py-5">
            <div class="grid grid-cols-[260px_202px] gap-6">
              <!-- Izquierda: nombre y vista previa (siempre a la vista mientras eliges el color) -->
              <div class="min-w-0">
                <div class="mb-2 flex items-baseline justify-between">
                  <label class="text-sm font-semibold" for="c-name">Nombre</label>
                  <span class="text-[13px] tabular-nums" :class="name.length >= MAX_NAME ? 'text-rose-500' : 'text-gray-400'">
                    {{ name.length }} / {{ MAX_NAME }}
                  </span>
                </div>
                <div class="flex items-center gap-3">
                  <span
                    class="size-11 shrink-0 rounded-xl ring-1 ring-inset ring-black/10 transition-[background-color] duration-300"
                    :style="{ backgroundColor: color }"
                    aria-hidden="true"
                  />
                  <div
                    class="flex h-11 min-w-0 flex-1 items-center rounded-xl border bg-card px-3.5 transition-all duration-300 ease-out-expo focus-within:border-indigo-500 focus-within:shadow-[0_0_0_4px_rgb(99_102_241/0.14)]"
                    :class="[nameTaken ? 'border-rose-300' : 'border-line hover:border-gray-300', shake ? 'animate-shake' : '']"
                  >
                    <input
                      id="c-name"
                      ref="nameEl"
                      v-model="name"
                      type="text"
                      :maxlength="MAX_NAME"
                      spellcheck="false"
                      autocomplete="off"
                      placeholder="Nombre de la colección"
                      class="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-gray-400"
                      @keydown.enter.prevent="save"
                    />
                  </div>
                </div>

                <Transition name="fade">
                  <p v-if="nameTaken" class="mt-2 text-[13px] text-rose-500">Ya existe una colección con ese nombre.</p>
                </Transition>

                <!-- Selector de color, debajo del nombre -->
                <div class="mt-4">
                  <ColorPicker v-model="color" :palette="COLLECTION_COLORS" :recent="recentColors" />
                </div>
              </div>

              <!-- Derecha: vista previa -->
              <div>
                <p class="mb-2 text-sm font-semibold">Vista previa</p>
                <div class="rounded-2xl border border-line bg-surface/60 p-3">
                  <div class="art-still relative h-[97px] overflow-hidden rounded-lg border border-line">
                    <CoverArt kind="generic" :tint="color" />
                    <span
                      class="absolute left-1.5 top-1.5 flex max-w-[88%] items-center gap-1 rounded-full bg-card/90 py-0.5 pl-1.5 pr-2 text-[11px] font-medium shadow-[0_1px_3px_rgb(0_0_0/0.1)] backdrop-blur"
                    >
                      <span class="size-1.5 shrink-0 rounded-full transition-colors duration-300" :style="{ background: color }" />
                      <span class="truncate">{{ name.trim() || 'Sin nombre' }}</span>
                    </span>
                  </div>
                  <div class="mt-2.5 flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-2.5 text-[13.5px] font-medium shadow-card">
                    <span class="size-2 shrink-0 rounded-[3px] transition-colors duration-300" :style="{ backgroundColor: color }" />
                    <span class="flex-1 truncate">{{ name.trim() || 'Sin nombre' }}</span>
                    <span class="text-[11px] font-normal tabular-nums text-gray-400">{{ count }}</span>
                  </div>
                </div>
                <p class="mt-2 px-0.5 text-[12px] leading-snug text-gray-500">Las ilustraciones «Neutra» se pintan con este color.</p>
              </div>
            </div>
          </div>

          <footer class="flex items-center justify-end gap-3 border-t border-line px-6 py-3.5">
            <button
              type="button"
              class="focus-ring h-11 rounded-xl border border-line px-5 text-[14.5px] font-medium transition-all duration-300 hover:bg-surface active:scale-95"
              @click="closeCollectionModal"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="invalid"
              class="focus-ring group flex h-11 items-center gap-2.5 rounded-xl bg-indigo-600 pl-4 pr-3 text-[14.5px] font-medium text-white shadow-[0_8px_20px_-6px_rgb(79_70_229/0.6)] transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-indigo-500 hover:shadow-[0_14px_26px_-8px_rgb(79_70_229/0.65)] active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
              @click="save"
            >
              <Icon name="check" :size="17" :stroke="2.4" class="transition-transform duration-500 ease-spring group-hover:scale-125" />
              Guardar cambios
              <kbd class="rounded-md bg-white/20 px-1.5 py-0.5 font-sans text-xs">{{ isMac ? '⌘ ↵' : 'Ctrl ↵' }}</kbd>
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
