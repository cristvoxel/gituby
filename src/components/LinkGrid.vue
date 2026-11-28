<script setup lang="ts">
import { computed } from 'vue'
import LinkCard from './LinkCard.vue'
import LinkRow from './LinkRow.vue'
import LinkSkeleton from './LinkSkeleton.vue'
import EmptyState from './EmptyState.vue'
import { useLibrary } from '@/stores/library'
import { pendingCards } from '@/stores/pending'

const { links, visible, view, hasQuery, resetFilters, nav } = useLibrary()

/**
 * Al salir, la card se saca del flujo del grid (position:absolute con su tamaño y
 * posición actuales). Así no ocupa espacio mientras entran las nuevas y el resto
 * se reacomoda con la animación FLIP sin saltos.
 */
function onBeforeLeave(el: Element) {
  const e = el as HTMLElement
  const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = e
  e.style.width = offsetWidth + 'px'
  e.style.height = offsetHeight + 'px'
  e.style.top = offsetTop + 'px'
  e.style.left = offsetLeft + 'px'
  e.style.position = 'absolute'
}

const state = computed<'empty' | 'none' | 'list'>(() => {
  if (pendingCards.value.length) return 'list' // hay una card creándose: se muestra su esqueleto
  if (!links.value.length) return 'empty'
  if (!visible.value.length) return 'none'
  return 'list'
})
</script>

<template>
  <Transition name="fade" mode="out-in">
    <EmptyState
      v-if="state === 'empty'"
      key="empty"
      title="Tu baúl está vacío"
      text="Guarda tu primer enlace con el botón “Añadir repositorio” de la barra lateral. Se abrirá en tu navegador con un clic desde su card."
    />

    <EmptyState
      v-else-if="state === 'none' && hasQuery"
      key="none-query"
      title="Sin resultados"
      text="Ningún repositorio coincide con tu búsqueda o tus filtros. Prueba con otros términos."
      action-label="Limpiar filtros"
      action-icon="reset"
      @action="resetFilters"
    />

    <EmptyState
      v-else-if="state === 'none' && nav === 'broken'"
      key="none-broken"
      title="Todo está sincronizado"
      text="Ningún repositorio guardado ha dejado de existir. Pulsa el botón de sincronizar de la barra superior para volver a comprobarlo."
    />

    <EmptyState
      v-else-if="state === 'none'"
      key="none-view"
      title="Aquí no hay nada todavía"
      text="Esta vista está vacía. Añade un repositorio o muévelo desde otra colección."
    />

    <TransitionGroup
      v-else
      :key="view"
      name="card-list"
      tag="div"
      :class="[
        'relative',
        view === 'grid' ? 'grid grid-cols-1 gap-4 min-[700px]:grid-cols-2 min-[1060px]:grid-cols-3 min-[1260px]:grid-cols-4 min-[1700px]:grid-cols-5' : 'flex flex-col gap-2.5',
      ]"
      @before-leave="onBeforeLeave"
    >
      <LinkSkeleton v-for="p in pendingCards" :key="`pending-${p.id}`" :pending="p" :list="view === 'list'" />
      <component
        :is="view === 'grid' ? LinkCard : LinkRow"
        v-for="(l, i) in visible"
        :key="l.id"
        :link="l"
        :index="i"
      />
    </TransitionGroup>
  </Transition>
</template>
