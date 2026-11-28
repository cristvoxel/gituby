import { ref } from 'vue'

export interface ToastItem {
  id: number
  message: string
  /** Texto en negrita al final del mensaje (p. ej. el nombre de la colección) */
  highlight?: string
  /** Segunda línea, más discreta, para aclaraciones */
  detail?: string
  tone: 'success' | 'info' | 'error' | 'loading'
  actionLabel?: string
  onAction?: () => void
  /** ms que permanece visible; 0 = se queda hasta que se actualice o se cierre (estado «cargando») */
  duration: number
  /** 0–1: si existe, el aviso «cargando» muestra una barra con porcentaje en vez de la barra indeterminada */
  progress?: number
}

export interface ToastInput {
  message: string
  highlight?: string
  detail?: string
  tone?: ToastItem['tone']
  actionLabel?: string
  onAction?: () => void
  duration?: number
  progress?: number
}

const items = ref<ToastItem[]>([])
let seq = 0

function dismiss(id: number) {
  items.value = items.value.filter((t) => t.id !== id)
}

function build(id: number, input: ToastInput): ToastItem {
  const tone = input.tone ?? 'success'
  return {
    id,
    message: input.message,
    highlight: input.highlight,
    detail: input.detail,
    tone,
    actionLabel: input.actionLabel,
    onAction: input.onAction,
    progress: input.progress,
    duration: input.duration ?? (tone === 'loading' ? 0 : input.actionLabel ? 6500 : 3200),
  }
}

function push(input: ToastInput): number {
  const id = ++seq
  // Máximo 3 a la vez: salen los más antiguos, pero nunca uno que esté cargando
  const next = [...items.value, build(id, input)]
  while (next.length > 3) {
    const i = next.findIndex((t) => t.tone !== 'loading')
    if (i === -1 || i === next.length - 1) break
    next.splice(i, 1)
  }
  items.value = next
  return id
}

/** Reemplaza el contenido de un aviso que sigue visible (p. ej. de «cargando» a «guardado»). */
function update(id: number, input: ToastInput): number {
  if (!items.value.some((t) => t.id === id)) return push(input) // si ya no está, el resultado no se pierde
  items.value = items.value.map((t) => (t.id === id ? build(id, input) : t))
  return id
}

export function useToast() {
  return { items, push, update, dismiss }
}

/* Estado a nivel de módulo: si este archivo cambia en desarrollo, se recarga la ventana entera para no quedarse con dos copias del estado (unas tarjetas leerían una y otras otra). */
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())
