<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import { avatarSrc, compact, langColor, timeAgo, type GhRepo } from '@/lib/github'

/** Fila de un resultado de búsqueda: casilla animada, avatar, datos del repositorio y estrellas */
const props = defineProps<{ repo: GhRepo; selected: boolean; saved: boolean; index: number }>()
const emit = defineEmits<{ toggle: [] }>()

const ago = computed(() => timeAgo(props.repo.updatedAt))
</script>

<template>
  <button
    type="button"
    data-row
    role="checkbox"
    :aria-checked="saved || selected"
    :aria-disabled="saved"
    :tabindex="saved ? -1 : 0"
    class="focus-ring group relative flex w-full animate-fade-up items-start gap-3.5 rounded-2xl border p-3.5 text-left transition-[transform,border-color,background-color,box-shadow,opacity] duration-300 ease-out-expo active:scale-[0.99]"
    :class="
      saved
        ? 'cursor-default border-line bg-card opacity-60'
        : selected
          ? 'border-indigo-400 bg-indigo-50 shadow-[0_0_0_3px_rgb(99_102_241/0.12)]'
          : 'border-line bg-card hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-card'
    "
    :style="{ '--i': Math.min(index, 12), animationDelay: `${Math.min(index, 12) * 28}ms` }"
    @click="!saved && emit('toggle')"
  >
    <!-- Casilla -->
    <span
      class="mt-1 grid size-[22px] shrink-0 place-items-center rounded-md border-2 transition-all duration-300 ease-spring"
      :class="
        saved
          ? 'border-emerald-500 bg-emerald-500 text-white'
          : selected
            ? 'scale-110 border-indigo-600 bg-indigo-600 text-white'
            : 'border-gray-300 text-transparent group-hover:border-indigo-400'
      "
    >
      <Icon name="check" :size="13" :stroke="3.2" />
    </span>

    <img
      :src="avatarSrc(repo.avatar)"
      alt=""
      loading="lazy"
      draggable="false"
      class="size-10 shrink-0 rounded-xl bg-surface object-cover ring-1 ring-black/5"
    />

    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2">
        <p class="min-w-0 truncate text-[15px] font-semibold tracking-tight">
          <span class="font-normal text-gray-400">{{ repo.owner }} /</span> {{ repo.name }}
        </p>
        <span v-if="repo.fork" class="flex shrink-0 items-center gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500">
          <Icon name="git-fork" :size="11" :stroke="2.2" /> Fork
        </span>
        <span v-if="repo.archived" class="flex shrink-0 items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-600">
          <Icon name="archive" :size="11" :stroke="2.2" /> Archivado
        </span>
      </div>
      <p class="mt-0.5 line-clamp-2 text-[13px] leading-[18px]" :class="repo.description ? 'text-gray-500' : 'italic text-gray-400'">
        {{ repo.description || 'Sin descripción' }}
      </p>
      <div class="mt-2 flex items-center gap-2 text-xs text-gray-400">
        <template v-if="repo.language">
          <span class="size-2.5 rounded-full" :style="{ background: langColor(repo.language) }" />
          <span>{{ repo.language }}</span>
          <span aria-hidden="true">·</span>
        </template>
        <span>Actualizado {{ ago }}</span>
      </div>
    </div>

    <div class="flex shrink-0 flex-col items-end gap-2">
      <span class="flex items-center gap-1 text-[13px] font-medium text-gray-500" :title="`${repo.stars.toLocaleString('es')} estrellas`">
        <Icon name="star" :size="14" :stroke="2" class="text-amber-400" />
        {{ compact(repo.stars) }}
      </span>
      <span
        v-if="saved"
        class="flex animate-pop items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-600"
      >
        <Icon name="check" :size="11" :stroke="3" /> Guardado
      </span>
    </div>
  </button>
</template>
