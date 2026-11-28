import { ref } from 'vue'
import { useLibrary } from '@/stores/library'
import { useToast } from '@/composables/useToast'
import { checkLink } from '@/lib/checkLink'
import { plural, sleep } from '@/lib/utils'

/* Sincronización: comprueba que cada enlace guardado siga existiendo. Los que dan 404 pasan a «Desincronizados».
   Estado a nivel de módulo: el botón de la barra superior y las cards leen lo mismo. */

const syncing = ref(false)
/** Ids que se están revisando ahora mismo: sus cards muestran el velo con el icono girando */
const checking = ref<Set<string>>(new Set())

const CONCURRENCY = 4
let ctrl: AbortController | null = null

function cancel() {
  ctrl?.abort()
}

async function start() {
  const lib = useLibrary()
  const toast = useToast()
  if (syncing.value) return

  const targets = lib.links.value.map((l) => ({ id: l.id, url: l.url, wasBroken: !!l.broken }))
  if (!targets.length) {
    toast.push({ message: 'No hay repositorios para sincronizar', tone: 'info' })
    return
  }

  syncing.value = true
  ctrl = new AbortController()
  const signal = ctrl.signal
  checking.value = new Set(targets.map((t) => t.id))

  const total = targets.length
  let done = 0
  let newlyBroken = 0
  let recovered = 0
  let unknown = 0
  const progress = (): Parameters<typeof toast.push>[0] => ({
    message: 'Sincronizando repositorios',
    detail: `${done} de ${total}`,
    tone: 'loading',
    progress: done / total,
    actionLabel: 'Cancelar',
    onAction: cancel,
  })
  const toastId = toast.push(progress())

  let next = 0
  async function worker() {
    while (!signal.aborted) {
      const i = next++
      if (i >= targets.length) return
      const t = targets[i]
      const status = await checkLink(t.url, signal)
      if (signal.aborted) return // al cancelar, lo que estaba en vuelo no se aplica
      if (status === 'unknown') unknown++
      else {
        lib.applyCheck(t.id, status === 'broken')
        if (status === 'broken' && !t.wasBroken) newlyBroken++
        if (status === 'ok' && t.wasBroken) recovered++
      }
      const rest = new Set(checking.value)
      rest.delete(t.id)
      checking.value = rest
      done++
      toast.update(toastId, progress())
      await sleep(90) // no ráfaga de peticiones contra GitHub
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, worker))

  const cancelled = signal.aborted
  syncing.value = false
  checking.value = new Set()
  ctrl = null

  const notes: string[] = []
  if (recovered) notes.push(`${plural(recovered, 'volvió a funcionar', 'volvieron a funcionar')}`)
  if (unknown) notes.push(`${plural(unknown, 'no se pudo comprobar', 'no se pudieron comprobar')} (sin conexión o límite de GitHub)`)

  if (cancelled) {
    toast.update(toastId, { message: 'Sincronización cancelada', detail: `${done} de ${total} comprobados`, tone: 'info' })
  } else if (newlyBroken > 0) {
    toast.update(toastId, {
      message: `${plural(newlyBroken, 'repositorio desincronizado', 'repositorios desincronizados')}`,
      detail: notes.join(' · ') || 'Ya no existen en su dirección',
      tone: 'error',
      actionLabel: 'Ver',
      onAction: () => lib.setNav('broken'),
      duration: 7000,
    })
  } else {
    toast.update(toastId, {
      message: 'Todo está sincronizado',
      detail: notes.join(' · ') || undefined,
      tone: 'success',
    })
  }
}

export function useSync() {
  return { syncing, checking, start, cancel, toggle: () => (syncing.value ? cancel() : void start()) }
}
