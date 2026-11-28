import { ref } from 'vue'

export type Theme = 'light' | 'dark'

const KEY = 'gituby:theme'

function initial(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* sin acceso a localStorage */
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const theme = ref<Theme>(initial())

function apply(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark')
  try {
    localStorage.setItem(KEY, t)
  } catch {
    /* ignorar */
  }
}

/** Modo claro / oscuro con revelado circular desde el punto de clic */
export function useTheme() {
  async function toggle(origin?: MouseEvent) {
    const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }

    if (!doc.startViewTransition || reduce) {
      theme.value = next
      apply(next)
      return
    }

    const el = origin?.currentTarget as HTMLElement | null
    const r = el?.getBoundingClientRect()
    const x = r ? r.left + r.width / 2 : window.innerWidth / 2
    const y = r ? r.top + r.height / 2 : 0
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))

    const vt = doc.startViewTransition(() => {
      theme.value = next
      apply(next)
    })
    try {
      await vt.ready
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
      )
    } catch {
      /* si la transición se cancela, el tema ya está aplicado */
    }
  }

  return { theme, toggle }
}
