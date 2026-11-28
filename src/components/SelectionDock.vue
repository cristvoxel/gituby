<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import Dropdown from './Dropdown.vue'
import AnimatedNumber from './AnimatedNumber.vue'
import { useLibrary } from '@/stores/library'
import { UNSORTED_COLOR } from '@/lib/art'

const { selected, visible, collections, getLink, clearSelection, selectAllVisible, setFavorite, moveLinks, removeLinks } =
  useLibrary()

const allFav = computed(
  () => selected.value.length > 0 && selected.value.every((id) => getLink(id)?.favorite),
)
const allSelected = computed(() => visible.value.length > 0 && selected.value.length === visible.value.length)
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center">
    <Transition name="dock">
      <div
        v-if="selected.length"
        class="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-line bg-card p-2 pl-4 text-sm text-fg shadow-pop"
      >
        <span class="mr-2 font-medium">
          <AnimatedNumber :value="selected.length" />
          {{ selected.length === 1 ? 'seleccionado' : 'seleccionados' }}
        </span>

        <button
          type="button"
          class="focus-ring h-9 rounded-xl px-3 text-gray-600 transition hover:bg-surface hover:text-fg active:scale-95"
          @click="allSelected ? clearSelection() : selectAllVisible()"
        >
          {{ allSelected ? 'Ninguno' : 'Todos' }}
        </button>

        <span class="mx-1 h-5 w-px bg-line" />

        <button
          type="button"
          class="focus-ring flex h-9 items-center gap-2 rounded-xl px-3 transition hover:bg-surface active:scale-95"
          @click="setFavorite(selected, !allFav)"
        >
          <Icon name="star" :size="16" :class="allFav ? 'fill-amber-400 text-amber-400' : ''" />
          Favorito
        </button>

        <Dropdown placement="top" panel-class="w-56">
          <template #trigger="{ toggle }">
            <button
              type="button"
              class="focus-ring flex h-9 items-center gap-2 rounded-xl px-3 transition hover:bg-surface active:scale-95"
              @click="toggle"
            >
              <Icon name="folder" :size="16" />
              Mover a
              <Icon name="chevron-down" :size="14" class="rotate-180 text-gray-400" />
            </button>
          </template>
          <template #default="{ close }">
            <button
              v-for="c in [...collections, null]"
              :key="c?.id ?? 'none'"
              type="button"
              class="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-gray-700 transition-colors hover:bg-surface"
              @click="(moveLinks(selected, c?.id ?? null), close())"
            >
              <span class="size-2.5 rounded-[3px]" :style="{ background: c?.color ?? UNSORTED_COLOR }" />
              {{ c?.name ?? 'Sin clasificar' }}
            </button>
          </template>
        </Dropdown>

        <button
          type="button"
          class="focus-ring flex h-9 items-center gap-2 rounded-xl px-3 text-rose-600 transition hover:bg-rose-50 active:scale-95"
          @click="removeLinks(selected)"
        >
          <Icon name="trash" :size="16" />
          Eliminar
        </button>

        <button
          type="button"
          aria-label="Cancelar selección"
          class="focus-ring ml-1 grid size-9 place-items-center rounded-xl text-gray-500 transition hover:bg-surface hover:text-fg active:scale-90"
          @click="clearSelection"
        >
          <Icon name="x" :size="16" :stroke="2.2" />
        </button>
      </div>
    </Transition>
  </div>
</template>
