import { ref } from 'vue'

/* ───────── Conversión de color ───────── */

export interface Hsv {
  h: number // 0–360
  s: number // 0–1
  v: number // 0–1
}

/** Acepta "#abc", "abc", "#aabbcc"… y devuelve "#aabbcc" en minúsculas, o null si no es válido */
export function normalizeHex(input: string): string | null {
  let s = input.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{3}$/.test(s)) s = s.replace(/./g, (c) => c + c)
  return /^[0-9a-f]{6}$/.test(s) ? `#${s}` : null
}

export function hexToHsv(hex: string): Hsv {
  const n = normalizeHex(hex) ?? '#000000'
  const r = parseInt(n.slice(1, 3), 16) / 255
  const g = parseInt(n.slice(3, 5), 16) / 255
  const b = parseInt(n.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const to = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

/* ───────── Colores recientes (se recuerdan entre sesiones) ───────── */

const KEY = 'gituby:recent-colors'
export const MAX_RECENT = 4

function load(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.map((c) => (typeof c === 'string' ? normalizeHex(c) : null)).filter((c): c is string => !!c).slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

export const recentColors = ref<string[]>(load())

/** Guarda colores al principio de la lista (el último de los argumentos queda primero) */
export function rememberColors(...colors: string[]) {
  let list = recentColors.value
  for (const c of colors) {
    const hex = normalizeHex(c)
    if (!hex) continue
    list = [hex, ...list.filter((x) => x !== hex)]
  }
  recentColors.value = list.slice(0, MAX_RECENT)
  try {
    localStorage.setItem(KEY, JSON.stringify(recentColors.value))
  } catch {
    /* ignorar */
  }
}

/* ───────── Degradado y colores aleatorios (organizar colecciones) ───────── */

interface Hsl {
  h: number // 0–360
  s: number // 0–1
  l: number // 0–1
}

function hexToHsl(hex: string): Hsl {
  const { h, s: sv, v } = hexToHsv(hex)
  const l = v * (1 - sv / 2)
  const s = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l)
  return { h, s, l }
}

function hslToHex({ h, s, l }: Hsl): string {
  const v = l + s * Math.min(l, 1 - l)
  return hsvToHex({ h, s: v === 0 ? 0 : 2 * (1 - l / v), v })
}

/**
 * `n` tonos del mismo color, del más claro (primero) al más oscuro (último). Con un solo elemento
 * se devuelve el color tal cual. Mantiene el tono y la saturación del color base.
 */
export function gradientShades(base: string, n: number, lightest = 0.7, darkest = 0.34): string[] {
  const hex = normalizeHex(base) ?? '#6366f1'
  if (n <= 0) return []
  if (n === 1) return [hex]
  const { h, s } = hexToHsl(hex)
  const sat = s < 0.1 ? s : Math.min(0.95, Math.max(0.45, s))
  return Array.from({ length: n }, (_, i) => hslToHex({ h, s: sat, l: lightest - (i / (n - 1)) * (lightest - darkest) }))
}

/** Generador pseudoaleatorio con semilla: el mismo valor da siempre la misma secuencia */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 31)

/** `n` colores distintos entre sí: los tonos se reparten con el ángulo áureo, así nunca se parecen dos seguidos */
export function randomColors(n: number, seed: number): string[] {
  const rnd = mulberry32(seed)
  const start = rnd() * 360
  return Array.from({ length: Math.max(0, n) }, (_, i) =>
    hslToHex({ h: (start + i * 137.508) % 360, s: 0.6 + rnd() * 0.18, l: 0.46 + rnd() * 0.1 }),
  )
}
