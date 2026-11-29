import { isTauri } from '@/lib/utils'
import { useToast } from './useToast'

const REPO_WINDOW = 'repo-viewer'
// Tamaño interior de la ventana del repositorio (px lógicos). Cámbialo aquí si la quieres más grande o pequeña.
const REPO_WIDTH = 1060
const REPO_HEIGHT = 615
let lastLabel: string | null = null // ventana de repositorio abierta (si la hay)

/** Abre la URL en una ventana propia de Gituby (sin salir de la app ni llenar el navegador de pestañas).
    Reutiliza siempre la misma ventana: al abrir otro enlace sustituye al anterior. Fuera de Tauri o ante
    cualquier fallo, cae al navegador. */
export async function openInApp(url: string, title?: string): Promise<boolean> {
  if (!isTauri() || !/^https?:\/\//i.test(url)) return openExternal(url)
  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
    const previous = lastLabel ? await WebviewWindow.getByLabel(lastLabel) : null
    if (previous) {
      try {
        await previous.destroy()
      } catch {
        /* ya estaba cerrada */
      }
    }
    // Etiqueta nueva cada vez: cerrar y crear con el mismo nombre en el acto puede chocar
    const label = `${REPO_WINDOW}-${Date.now()}`
    lastLabel = label
    // Centrada en el escritorio. Se pide centrada al crearla y, en cuanto existe, se vuelve a centrar a mano:
    // algunos entornos de Linux ignoran la primera petición y la dejan en la esquina superior izquierda.
    // Además va «hija» de la ventana principal: así el gestor de ventanas la coloca sobre ella y la mantiene delante.
    const dark = document.documentElement.classList.contains('dark')
    const win = new WebviewWindow(label, {
      url,
      title: title ? `${title} · Gituby` : 'Gituby',
      width: REPO_WIDTH,
      height: REPO_HEIGHT,
      minWidth: 640,
      minHeight: 480,
      center: true,
      parent: 'main',
      // Fondo del color de GitHub (oscuro o claro según la app): mientras carga la página no se ve un cuadro en blanco
      backgroundColor: dark ? '#0d1117' : '#ffffff',
      theme: dark ? 'dark' : 'light',
    })
    void win.once('tauri://created', () => {
      void win.center().catch(() => {})
    })
    // Si la ventana no se pudo crear, se abre en el navegador
    void win.once('tauri://error', () => void openExternal(url))
    return true
  } catch {
    return openExternal(url)
  }
}

/** Abre la URL en el navegador del sistema (Tauri) o en una pestaña (modo web de desarrollo) */
export async function openExternal(url: string): Promise<boolean> {
  try {
    if (isTauri()) {
      const { openUrl } = await import('@tauri-apps/plugin-opener')
      await openUrl(url)
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
    return true
  } catch {
    useToast().push({ message: 'No se pudo abrir el enlace', tone: 'error' })
    return false
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
