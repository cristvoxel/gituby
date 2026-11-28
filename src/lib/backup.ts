import type { ArtKind, CardPrefs, Collection, CoverMode, LinkItem, SortKey, ViewMode } from '@/types'
import { isTauri } from '@/lib/utils'

/**
 * Copia de seguridad de Gituby: un único JSON con las colecciones y, dentro de cada enlace,
 * la colección a la que pertenece (collectionId), sus etiquetas y el resto de sus datos.
 */

export const BACKUP_APP = 'gituby'
export const BACKUP_VERSION = 1

export interface BackupSettings {
  sort?: SortKey
  view?: ViewMode
  cards?: Partial<CardPrefs>
}

export interface BackupFile {
  app: typeof BACKUP_APP
  version: number
  exportedAt: string
  collections: Collection[]
  links: LinkItem[]
  settings: BackupSettings
}

export interface ParsedBackup {
  collections: Collection[]
  links: LinkItem[]
  settings: BackupSettings
  /** Entradas que no tenían el formato mínimo y se descartaron al leer el archivo */
  invalid: number
  exportedAt?: string
}

export function buildBackup(input: { collections: Collection[]; links: LinkItem[]; settings: BackupSettings }): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    // Copia plana: nada de proxies reactivos ni referencias compartidas con el estado
    collections: JSON.parse(JSON.stringify(input.collections)),
    links: JSON.parse(JSON.stringify(input.links)),
    settings: JSON.parse(JSON.stringify(input.settings)),
  }
}

export function backupFilename(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `gituby-backup-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`
}

/* ───────────── Lectura y validación ───────────── */

const SORTS: SortKey[] = ['recent', 'oldest', 'az', 'za', 'opened']
const VIEWS: ViewMode[] = ['grid', 'list']
const COVERS: CoverMode[] = ['repo', 'custom', 'auto']
const ARTS: ArtKind[] = ['cube', 'nodes', 'terminal', 'app', 'tiles', 'hills', 'game', 'web', 'generic']

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '')

function readCollection(raw: unknown): Collection | null {
  if (!isObj(raw)) return null
  const name = str(raw.name, 28).trim()
  const id = str(raw.id, 80).trim()
  if (!name || !id) return null
  const arts = Array.isArray(raw.arts) ? (raw.arts.filter((a) => ARTS.includes(a as ArtKind)) as ArtKind[]) : []
  return {
    id,
    name,
    badge: str(raw.badge, 28).trim() || name,
    color: /^#[0-9a-f]{3,8}$/i.test(str(raw.color, 12)) ? str(raw.color, 12) : '#6366f1',
    arts: arts.length ? arts : ['generic'],
  }
}

function readLink(raw: unknown): LinkItem | null {
  if (!isObj(raw)) return null
  const url = str(raw.url, 2000).trim()
  if (!/^https?:\/\//i.test(url)) return null
  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.filter((t): t is string => typeof t === 'string').map((t) => t.trim().slice(0, 40)).filter(Boolean))]
    : []
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now()
  const item: LinkItem = {
    id: str(raw.id, 80).trim(),
    url,
    title: str(raw.title, 300).trim() || url,
    description: str(raw.description, 2000),
    tags,
    collectionId: typeof raw.collectionId === 'string' && raw.collectionId ? raw.collectionId : null,
    coverMode: COVERS.includes(raw.coverMode as CoverMode) ? (raw.coverMode as CoverMode) : 'auto',
    favorite: raw.favorite === true,
    createdAt,
  }
  if (typeof raw.repoImage === 'string' && raw.repoImage) item.repoImage = raw.repoImage.slice(0, 2000)
  // Las imágenes subidas son data URLs: se aceptan tal cual (ya vienen redimensionadas)
  if (typeof raw.customImage === 'string' && raw.customImage.startsWith('data:image/')) item.customImage = raw.customImage
  if (ARTS.includes(raw.art as ArtKind)) item.art = raw.art as ArtKind
  if (typeof raw.openedAt === 'number' && Number.isFinite(raw.openedAt)) item.openedAt = raw.openedAt
  if (raw.broken === true) item.broken = true
  if (typeof raw.checkedAt === 'number' && Number.isFinite(raw.checkedAt)) item.checkedAt = raw.checkedAt
  // Sin imagen, el modo «repo»/«custom» no tiene sentido
  if (item.coverMode === 'repo' && !item.repoImage) item.coverMode = 'auto'
  if (item.coverMode === 'custom' && !item.customImage) item.coverMode = 'auto'
  return item
}

export class BackupError extends Error {}

/** Interpreta el texto de un archivo de copia. Lanza BackupError con un mensaje legible si no sirve. */
export function parseBackup(text: string): ParsedBackup {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    throw new BackupError('El archivo no es un JSON válido')
  }
  if (!isObj(data)) throw new BackupError('El archivo no tiene el formato de una copia de Gituby')
  if (data.app !== undefined && data.app !== BACKUP_APP) throw new BackupError('Este archivo no es una copia de Gituby')
  if (typeof data.version === 'number' && data.version > BACKUP_VERSION) {
    throw new BackupError('La copia es de una versión más nueva de Gituby')
  }
  if (!Array.isArray(data.links) && !Array.isArray(data.collections)) {
    throw new BackupError('El archivo no contiene colecciones ni repositorios')
  }

  let invalid = 0
  const collections: Collection[] = []
  for (const raw of Array.isArray(data.collections) ? data.collections : []) {
    const c = readCollection(raw)
    if (c) collections.push(c)
    else invalid++
  }
  const links: LinkItem[] = []
  for (const raw of Array.isArray(data.links) ? data.links : []) {
    const l = readLink(raw)
    if (l) links.push(l)
    else invalid++
  }

  const s = isObj(data.settings) ? data.settings : {}
  const cards = isObj(s.cards) ? s.cards : {}
  const settings: BackupSettings = {}
  if (SORTS.includes(s.sort as SortKey)) settings.sort = s.sort as SortKey
  if (VIEWS.includes(s.view as ViewMode)) settings.view = s.view as ViewMode
  const cardKeys = ['hideCollection', 'hideTitle', 'hideDescription', 'hideTags'] as const
  for (const k of cardKeys) {
    if (typeof cards[k] === 'boolean') (settings.cards ??= {})[k] = cards[k] as boolean
  }

  return {
    collections,
    links,
    settings,
    invalid,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : undefined,
  }
}

/* ───────────── Guardado en disco ───────────── */

export interface SavedBackup {
  /** Ruta completa del archivo (solo en la app de escritorio) */
  path?: string
  /** Carpeta donde quedó */
  folder?: string
}

/**
 * En la app de escritorio el archivo lo escribe un comando de Rust (save_backup) en Descargas,
 * porque las descargas por enlace/blob del webview no funcionan dentro de Tauri.
 * En el navegador (npm run dev) se usa una descarga normal.
 */
export async function saveBackupFile(filename: string, contents: string): Promise<SavedBackup> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core')
    const path = await invoke<string>('save_backup', { filename, contents })
    const folder = path.replace(/[\\/][^\\/]*$/, '')
    return { path, folder }
  }
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return {}
}

/** Muestra el archivo en el explorador del sistema (si el sistema lo permite). */
export async function revealFile(path: string): Promise<boolean> {
  try {
    const { revealItemInDir } = await import('@tauri-apps/plugin-opener')
    await revealItemInDir(path)
    return true
  } catch {
    return false
  }
}
