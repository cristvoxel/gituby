<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { useContextMenu, type MenuItem } from '@/composables/useContextMenu'

const { state, hide } = useContextMenu()
const el = ref<HTMLElement | null>(null)
const pos = ref({ x: 0, y: 0 })

// Ajusta la posición para que el menú no se salga de la ventana
watch(
  () => state.open,
  async (open) => {
    if (!open) return
    pos.value = { x: state.x, y: state.y }
    await nextTick()
    const r = el.value?.getBoundingClientRect()
    if (!r) return
    pos.value = {
      x: Math.max(8, Math.min(state.x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min(state.y, window.innerHeight - r.height - 8)),
    }
  },
)

function select(item: MenuItem) {
  hide()
  item.onSelect?.()
}

function onPointerDown(e: PointerEvent) {
  if (state.open && el.value && !el.value.contains(e.target as Node)) hide()
}
function onKey(e: KeyboardEvent) {
  if (state.open && e.key === 'Escape') hide()
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('keydown', onKey)
  window.addEventListener('blur', hide)
  window.addEventListener('resize', hide)
  document.addEventListener('scroll', hide, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('blur', hide)
  window.removeEventListener('resize', hide)
  document.removeEventListener('scroll', hide, true)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="pop">
      <div
        v-if="state.open"
        ref="el"
        class="fixed z-[80] w-56 origin-top-left rounded-2xl border border-line bg-card p-1.5 shadow-pop"
        :style="{ left: pos.x + 'px', top: pos.y + 'px' }"
        @contextmenu.prevent
      >
        <template v-for="(item, i) in state.items" :key="i">
          <div v-if="item.separator" class="my-1 h-px bg-line" />
          <button
            v-else
            type="button"
            class="flex h-9 w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors"
            :class="item.danger ? 'text-rose-600 hover:bg-rose-50' : 'text-gray-700 hover:bg-surface'"
            @click="select(item)"
          >
            <Icon v-if="item.icon" :name="item.icon" :size="16" :class="item.danger ? '' : 'text-gray-400'" />
            {{ item.label }}
          </button>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>
