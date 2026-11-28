import { useLibrary } from '@/stores/library'
import { useToast } from './useToast'
import { saving } from './useSaveRepos'
import { BackupError, backupFilename, buildBackup, parseBackup, revealFile, saveBackupFile, type ParsedBackup } from '@/lib/backup'
import { urlKey } from '@/lib/meta'
import { normalizeText, plural, sleep, uid } from '@/lib/utils'
import type { Collection, LinkItem } from '@/types'

/** Enlaces que se incorporan por tanda: entre tanda y tanda se cede el hilo para que la barra se anime */
const CHUNK = 40
const MIN_VISIBLE_MS = 700

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 16))

/** Guarda en Descargas un JSON con todas las colecciones y repositorios. */
export async function exportBackup(): Promise<boolean> {
  const lib = useLibrary()
  const toast = useToast()
  try {
    const backup = buildBackup({
      collections: lib.collections.value,
      links: lib.links.value,
      settings: { sort: lib.sort.value, view: lib.view.value, cards: { ...lib.cardPrefs.value } },
    })
    const saved = await saveBackupFile(backupFilename(), JSON.stringify(backup, null, 2))
    const path = saved.path
    toast.push({
      message: `Copia guardada (${plural(backup.links.length, 'repositorio', 'repositorios')}):`,
      highlight: path ? (path.split(/[\\/]/).pop() ?? 'Descargas') : 'Descargas',
      actionLabel: path ? 'Mostrar' : undefined,
      duration: 7000,
      onAction: path
        ? async () => {
            if (!(await revealFile(path))) toast.push({ message: 'Está en', highlight: saved.folder ?? path, duration: 6000 })
          }
        : undefined,
    })
    return true
  } catch (e) {
    toast.push({
      message: 'No se pudo guardar la copia',
      highlight: typeof e === 'string' ? e : undefined,
      tone: 'error',
      duration: 6000,
    })
    return false
  }
}

export interface ImportSummary {
  links: number
  collections: number
  skippedLinks: number
  skippedCollections: number
}

/**
 * Importa una copia de seguridad. Nunca bloquea: lo que ya existe (mismo enlace o misma colección por nombre)
 * se omite y se sigue con lo siguiente. Muestra el avance en el aviso inferior con una barra de porcentaje.
 */
export async function importBackup(text: string): Promise<boolean> {
  const toast = useToast()
  const lib = useLibrary()

  if (saving.value) {
    toast.push({ message: 'Espera a que termine el guardado en curso', tone: 'info' })
    return false
  }

  let parsed: ParsedBackup
  try {
    parsed = parseBackup(text)
  } catch (e) {
    toast.push({
      message: e instanceof BackupError ? e.message : 'No se pudo leer el archivo',
      tone: 'error',
      duration: 5000,
    })
    return false
  }

  const { collections: backupCols, links: backupLinks } = parsed
  if (!backupCols.length && !backupLinks.length) {
    toast.push({ message: 'La copia no tiene nada que importar', tone: 'info' })
    return false
  }

  saving.value = true // bloquea pegar / buscar en GitHub mientras se importa
  let cancelled = false
  const total = backupCols.length + backupLinks.length
  let done = 0
  const loading = () => ({
    tone: 'loading' as const,
    message: 'Importando copia',
    highlight: `${done} de ${total}`,
    progress: total ? done / total : 1,
    actionLabel: 'Cancelar',
    onAction: () => {
      cancelled = true
    },
  })
  const toastId = toast.push(loading())

  const addedCollections: Collection[] = []
  const addedLinkIds: string[] = []
  const summary: ImportSummary = { links: 0, collections: 0, skippedLinks: 0, skippedCollections: 0 }

  try {
    const minVisible = sleep(MIN_VISIBLE_MS)

    /* 1) Colecciones: si ya hay una con el mismo nombre se reutiliza (sus enlaces van a ella) */
    const byName = new Map(lib.collections.value.map((c) => [normalizeText(c.name), c.id]))
    const usedIds = new Set(lib.collections.value.map((c) => c.id))
    const colMap = new Map<string, string>() // id en la copia → id en la app
    const newCols: Collection[] = []
    for (const c of backupCols) {
      const key = normalizeText(c.name)
      const existing = byName.get(key)
      if (existing) {
        colMap.set(c.id, existing)
        summary.skippedCollections++
      } else {
        const id = usedIds.has(c.id) ? 'c-' + uid().slice(0, 8) : c.id
        usedIds.add(id)
        byName.set(key, id)
        colMap.set(c.id, id)
        newCols.push({ ...c, id })
      }
      done++
    }
    if (newCols.length) {
      lib.collections.value = [...lib.collections.value, ...newCols]
      addedCollections.push(...newCols)
      summary.collections = newCols.length
    }
    toast.update(toastId, loading())
    await minVisible

    /* 2) Enlaces, por tandas */
    const knownUrls = new Set(lib.links.value.map((l) => urlKey(l.url)))
    const usedLinkIds = new Set(lib.links.value.map((l) => l.id))
    for (let i = 0; i < backupLinks.length && !cancelled; i += CHUNK) {
      const batch: LinkItem[] = []
      for (const l of backupLinks.slice(i, i + CHUNK)) {
        const key = urlKey(l.url)
        if (knownUrls.has(key)) {
          summary.skippedLinks++
          continue
        }
        knownUrls.add(key)
        const id = l.id && !usedLinkIds.has(l.id) ? l.id : uid()
        usedLinkIds.add(id)
        batch.push({ ...l, id, collectionId: l.collectionId ? (colMap.get(l.collectionId) ?? null) : null })
      }
      done += Math.min(CHUNK, backupLinks.length - i)
      if (batch.length) {
        lib.links.value = [...lib.links.value, ...batch]
        addedLinkIds.push(...batch.map((l) => l.id))
        summary.links += batch.length
      }
      toast.update(toastId, loading())
      await nextFrame()
    }

    /* 3) Ajustes de la app que venían en la copia (solo si se terminó) */
    if (!cancelled) {
      const s = parsed.settings
      if (s.sort) lib.sort.value = s.sort
      if (s.view) lib.view.value = s.view
      if (s.cards) lib.cardPrefs.value = { ...lib.cardPrefs.value, ...s.cards }
    }

    const nothing = !summary.links && !summary.collections
    const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

    // Lo que se añadió, en la línea principal
    const added = [
      summary.links ? n(summary.links, 'repositorio nuevo', 'repositorios nuevos') : '',
      summary.collections ? n(summary.collections, 'colección nueva', 'colecciones nuevas') : '',
    ].filter(Boolean)
    // Lo que no se añadió, explicado aparte para no confundir repositorios con colecciones
    const notes = [
      summary.skippedCollections
        ? `${n(summary.skippedCollections, 'colección ya existía', 'colecciones ya existían')} (sus repositorios se añadieron a ${summary.skippedCollections === 1 ? 'esa' : 'esas'})`
        : '',
      summary.skippedLinks ? `${n(summary.skippedLinks, 'repositorio repetido omitido', 'repositorios repetidos omitidos')}` : '',
    ].filter(Boolean)

    toast.update(toastId, {
      tone: nothing && !cancelled ? 'info' : 'success',
      message: cancelled ? 'Importación cancelada:' : nothing ? 'No había nada nuevo que importar' : 'Copia importada:',
      highlight: added.join(' · ') || (cancelled && nothing ? 'no se añadió nada' : undefined),
      detail: notes.join(' · ') || undefined,
      actionLabel: summary.links || summary.collections ? 'Deshacer' : undefined,
      duration: notes.length ? 9000 : 7000,
      onAction: () => {
        const ids = new Set(addedLinkIds)
        const cols = new Set(addedCollections.map((c) => c.id))
        lib.links.value = lib.links.value.filter((l) => !ids.has(l.id))
        lib.collections.value = lib.collections.value.filter((c) => !cols.has(c.id))
        if (lib.nav.value.startsWith('col:') && cols.has(lib.nav.value.slice(4))) lib.nav.value = 'all'
      },
    })
    return summary.links > 0 || summary.collections > 0
  } catch {
    toast.update(toastId, {
      tone: 'error',
      message: 'La importación se interrumpió',
      highlight: summary.links ? `${plural(summary.links, 'repositorio añadido', 'repositorios añadidos')}` : undefined,
      duration: 6000,
    })
    return false
  } finally {
    saving.value = false
  }
}

/** Lee un archivo elegido por el usuario e inicia la importación. */
export async function importBackupFile(file: File): Promise<boolean> {
  const toast = useToast()
  if (file.size > 80 * 1024 * 1024) {
    toast.push({ message: 'El archivo es demasiado grande para ser una copia de Gituby', tone: 'error' })
    return false
  }
  let text: string
  try {
    text = await file.text()
  } catch {
    toast.push({ message: 'No se pudo leer el archivo', tone: 'error' })
    return false
  }
  return importBackup(text)
}
