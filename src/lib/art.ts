import type { ArtKind, Collection, LinkItem } from '@/types'
import { hash } from './utils'

export const UNSORTED_COLOR = '#9ca3af'

/** Ilustraciones que se pueden elegir al crear o editar un enlace (independientes de la colección) */
export const ART_OPTIONS: { kind: ArtKind; label: string }[] = [
  { kind: 'cube', label: 'Cubo 3D' },
  { kind: 'nodes', label: 'Nodos' },
  { kind: 'terminal', label: 'Terminal' },
  { kind: 'app', label: 'App' },
  { kind: 'tiles', label: 'Píxeles' },
  { kind: 'hills', label: 'Paisaje' },
  { kind: 'game', label: 'Juego' },
  { kind: 'web', label: 'Web' },
  { kind: 'generic', label: 'Neutra' },
]

/** Ilustración inicial de un enlace nuevo: estable según su id, nunca la neutra */
export function defaultArt(seed: string): ArtKind {
  const pool = ART_OPTIONS.filter((a) => a.kind !== 'generic')
  return pool[hash(seed) % pool.length].kind
}

/** Elige de forma estable una ilustración según la colección del enlace */
export function artFor(seed: string, collection: Collection | null): ArtKind {
  const arts = collection?.arts?.length ? collection.arts : (['generic'] as ArtKind[])
  return arts[hash(seed) % arts.length]
}

export interface ResolvedCover {
  /** URL de imagen (remota o data URL). Si falta, se pinta la ilustración */
  src?: string
  art: ArtKind
  tint: string
  seed: number
}

export function resolveCover(link: LinkItem, collection: Collection | null): ResolvedCover {
  let src: string | undefined
  if (link.coverMode === 'custom' && link.customImage) src = link.customImage
  else if (link.coverMode === 'repo' && link.repoImage) src = link.repoImage
  return {
    src,
    art: link.art ?? artFor(link.id, collection),
    tint: collection?.color ?? UNSORTED_COLOR,
    seed: hash(link.id),
  }
}
