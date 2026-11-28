<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    align?: 'left' | 'right'
    placement?: 'bottom' | 'top'
    panelClass?: string
  }>(),
  { align: 'left', placement: 'bottom', panelClass: '' },
)

const open = ref(false)
const root = ref<HTMLElement | null>(null)

function toggle() {
  open.value = !open.value
}
function close() {
  open.value = false
}

function onPointerDown(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) close()
}
// En captura para que Esc cierre solo el menú y no el modal que lo contiene
function onKey(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    e.stopPropagation()
    close()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKey, true)
})

defineExpose({ close, toggle, open })
</script>

<template>
  <div ref="root" class="relative inline-block">
    <slot name="trigger" :open="open" :toggle="toggle" :close="close" />
    <Transition :name="props.placement === 'top' ? 'pop-up' : 'pop'">
      <div
        v-if="open"
        class="absolute z-40 rounded-2xl border border-line bg-card p-1.5 shadow-pop"
        :class="[
          props.placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          props.align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
          props.panelClass,
        ]"
      >
        <slot :close="close" />
      </div>
    </Transition>
  </div>
</template>
