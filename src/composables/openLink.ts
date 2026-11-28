import { isTauri } from '@/lib/utils'
import { useToast } from './useToast'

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
