export type ArtKind =
  | 'cube'
  | 'nodes'
  | 'terminal'
  | 'app'
  | 'tiles'
  | 'hills'
  | 'game'
  | 'web'
  | 'generic'

export interface Collection {
  id: string
  /** Nombre completo, se muestra en el aside (p. ej. "Blender Addons") */
  name: string
  /** Etiqueta corta en singular que aparece sobre la card (p. ej. "Blender Addon") */
  badge: string
  color: string
  /** Ilustraciones automáticas disponibles para esta colección */
  arts: ArtKind[]
}

export type CoverMode = 'repo' | 'custom' | 'auto'

export interface LinkItem {
  id: string
  url: string
  title: string
  description: string
  tags: string[]
  /** null = "Sin clasificar" */
  collectionId: string | null
  coverMode: CoverMode
  /** Imagen detectada en el enlace (og:image) */
  repoImage?: string
  /** Imagen subida por el usuario (data URL redimensionada) */
  customImage?: string
  /** Fuerza una ilustración concreta; si no existe se elige según la colección */
  art?: ArtKind
  favorite: boolean
  createdAt: number
  openedAt?: number
  /** true si la última sincronización no encontró el enlace (404/410): va a «Desincronizados» */
  broken?: boolean
  /** Cuándo se comprobó por última vez (ms epoch) */
  checkedAt?: number
}

export type LinkDraft = Omit<LinkItem, 'createdAt' | 'openedAt' | 'id'> & { id?: string }

export type SortKey = 'recent' | 'oldest' | 'az' | 'za' | 'opened'
export type ViewMode = 'grid' | 'list'
export type DateRange = 'any' | '7d' | '30d'
export type NavKey = 'all' | 'favorites' | 'unsorted' | 'broken' | `col:${string}`

/** Preferencias visuales de las cards (solo afectan a cómo se muestran, nunca a los datos ni a los filtros) */
export interface CardPrefs {
  hideCollection: boolean
  hideTitle: boolean
  hideDescription: boolean
  hideTags: boolean
}
