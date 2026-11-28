<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import type { PendingCard } from '@/stores/pending'
import { useLibrary } from '@/stores/library'

/**
 * Esqueleto de una card que se está creando. Lo que ya se sabe (colección, título) se muestra
 * real; lo que falta (imagen, descripción) late con un brillo que lo recorre.
 *
 * Mide exactamente lo mismo que una card sin etiquetas (que es como nace un enlace pegado):
 * misma portada 2:1, mismo título y descripción de 2 líneas, y sin fila de etiquetas. Así, al
 * cargar, la card real ocupa el mismo hueco y nada se reacomoda.
 */
defineProps<{ pending: PendingCard; list?: boolean }>()
const { cardPrefs } = useLibrary()
/* Igual que LinkCard: con el nombre oculto la portada ocupa su hueco (toda la franja si no queda nada debajo) */
const hasBody = computed(() => !cardPrefs.value.hideTitle || !cardPrefs.value.hideDescription)
const coverPad = computed(() => (!cardPrefs.value.hideTitle ? 'h-0' : hasBody.value ? 'h-[25px]' : 'h-[51px]'))
</script>

<template>
  <!-- Vista de cuadrícula -->
  <article
    v-if="!list"
    class="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card"
    style="--i: 0"
    aria-busy="true"
    :aria-label="`Guardando ${pending.title}`"
  >
    <div class="skeleton relative">
      <div class="aspect-[2/1]" />
      <div :class="coverPad" />
      <span
        v-if="!cardPrefs.hideCollection"
        class="absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5 rounded-full bg-card/90 py-1 pl-2 pr-2.5 text-xs font-medium shadow-[0_1px_3px_rgb(0_0_0/0.1)]"
      >
        <span class="size-1.5 rounded-full" :style="{ background: pending.color }" />
        {{ pending.badge }}
      </span>
      <span class="absolute right-2.5 top-2.5 z-10 size-8 rounded-full bg-card/70" />

      <div class="absolute inset-0 z-10 grid place-items-center">
        <span
          class="flex animate-pop items-center gap-2 rounded-full bg-card/95 px-3.5 py-1.5 text-[13px] font-medium text-gray-600 shadow-card"
        >
          <Icon name="loader" :size="14" :stroke="2.4" class="animate-spin-fast text-indigo-500" />
          Leyendo repositorio…
        </span>
      </div>
    </div>

    <div v-if="hasBody" class="flex flex-1 flex-col px-4 pb-4" :class="cardPrefs.hideTitle ? 'pt-3' : 'pt-3.5'">
      <h3 v-if="!cardPrefs.hideTitle" class="truncate text-[15.5px] font-semibold leading-snug tracking-tight">{{ pending.title }}</h3>
      <div v-if="!cardPrefs.hideDescription" class="flex h-9 flex-col justify-center gap-2" :class="cardPrefs.hideTitle ? '' : 'mt-1'">
        <span class="skeleton block h-2.5 w-full rounded-full" />
        <span class="skeleton block h-2.5 w-2/3 rounded-full" style="animation-delay: 120ms" />
      </div>
    </div>
  </article>

  <!-- Vista de lista -->
  <article
    v-else
    class="relative flex items-center gap-4 rounded-2xl border border-line bg-card p-2.5 pr-4 shadow-card"
    style="--i: 0"
    aria-busy="true"
    :aria-label="`Guardando ${pending.title}`"
  >
    <div class="skeleton relative h-[62px] w-[124px] shrink-0 rounded-xl">
      <span class="absolute inset-0 z-10 grid place-items-center">
        <Icon name="loader" :size="18" :stroke="2.4" class="animate-spin-fast text-indigo-500" />
      </span>
    </div>
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2.5">
        <h3 class="truncate text-[16px] font-semibold tracking-tight">{{ pending.title }}</h3>
        <span class="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-gray-600">
          <span class="size-1.5 rounded-full" :style="{ background: pending.color }" />
          {{ pending.badge }}
        </span>
      </div>
      <span v-if="!cardPrefs.hideDescription" class="skeleton mt-2 block h-3 w-1/2 rounded-full" />
    </div>
    <span class="hidden items-center gap-2 text-[13px] text-gray-400 lg:flex">Leyendo repositorio…</span>
  </article>
</template>
