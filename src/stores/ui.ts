import { ref } from 'vue'

/** Estado de interfaz compartido: modal de añadir/editar y foco del buscador */
export const modalOpen = ref(false)
export const editingId = ref<string | null>(null)
export const searchFocusTick = ref(0)

export function openAdd() {
  editingId.value = null
  modalOpen.value = true
}

export function openEdit(id: string) {
  editingId.value = id
  modalOpen.value = true
}

export function closeModal() {
  modalOpen.value = false
}

/** Modal de búsqueda de repositorios en GitHub */
export const githubModalOpen = ref(false)
export function openGithub() {
  githubModalOpen.value = true
}
export function closeGithub() {
  githubModalOpen.value = false
}

/** Modal para editar una colección (nombre y color) */
export const collectionModalOpen = ref(false)
export const editingCollectionId = ref<string | null>(null)

export function openCollectionEdit(id: string) {
  editingCollectionId.value = id
  collectionModalOpen.value = true
}

export function closeCollectionModal() {
  collectionModalOpen.value = false
}

/** Modal para organizar las colecciones (orden y colores) */
export const organizeModalOpen = ref(false)
export function openOrganize() {
  organizeModalOpen.value = true
}
export function closeOrganize() {
  organizeModalOpen.value = false
}

/** Modal de configuración de la app */
export const settingsModalOpen = ref(false)
export function openSettings() {
  settingsModalOpen.value = true
}
export function closeSettings() {
  settingsModalOpen.value = false
}

export function focusSearch() {
  searchFocusTick.value++
}

/** Aside minimizado (se recuerda entre sesiones) */
const SIDEBAR_KEY = 'gituby:sidebar-collapsed'
function loadCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1'
  } catch {
    return false
  }
}
export const sidebarCollapsed = ref(loadCollapsed())

export function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value
  try {
    localStorage.setItem(SIDEBAR_KEY, sidebarCollapsed.value ? '1' : '0')
  } catch {
    /* ignorar */
  }
}

/* Estado a nivel de módulo: si este archivo cambia en desarrollo, se recarga la ventana entera para no quedarse con dos copias del estado (unas tarjetas leerían una y otras otra). */
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())
