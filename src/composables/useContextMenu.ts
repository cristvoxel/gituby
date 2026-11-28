import { reactive } from 'vue'

export interface MenuItem {
  label?: string
  icon?: string
  danger?: boolean
  separator?: boolean
  onSelect?: () => void
}

const state = reactive({
  open: false,
  x: 0,
  y: 0,
  items: [] as MenuItem[],
})

function show(e: MouseEvent, items: MenuItem[]) {
  e.preventDefault()
  e.stopPropagation()
  state.items = items
  state.x = e.clientX
  state.y = e.clientY
  state.open = true
}

function hide() {
  state.open = false
}

export function useContextMenu() {
  return { state, show, hide }
}
