import { ref } from 'vue'

/** Card «en camino»: se muestra como esqueleto mientras se valida un enlace pegado */
export interface PendingCard {
  id: string
  /** "usuario/repo" */
  path: string
  /** Título provisional, el mismo con el que se guardará */
  title: string
  /** Nombre y color de la colección de destino */
  badge: string
  color: string
}

export const pendingCards = ref<PendingCard[]>([])

export function addPending(items: PendingCard[]) {
  pendingCards.value = [...items, ...pendingCards.value]
}

export function removePending(ids: string[]) {
  const set = new Set(ids)
  if (pendingCards.value.some((p) => set.has(p.id))) pendingCards.value = pendingCards.value.filter((p) => !set.has(p.id))
}
