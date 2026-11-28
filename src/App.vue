<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Sidebar from '@/components/Sidebar.vue'
import TopBar from '@/components/TopBar.vue'
import PageHeader from '@/components/PageHeader.vue'
import LinkGrid from '@/components/LinkGrid.vue'
import LinkModal from '@/components/LinkModal.vue'
import CollectionModal from '@/components/CollectionModal.vue'
import GithubModal from '@/components/GithubModal.vue'
import SettingsModal from '@/components/SettingsModal.vue'
import OrganizeModal from '@/components/OrganizeModal.vue'
import ToastHost from '@/components/ToastHost.vue'
import ContextMenu from '@/components/ContextMenu.vue'
import SelectionDock from '@/components/SelectionDock.vue'
import { useLibrary } from '@/stores/library'
import {
  collectionModalOpen,
  focusSearch,
  githubModalOpen,
  modalOpen,
  openAdd,
  openGithub,
  organizeModalOpen,
  settingsModalOpen,
  toggleSidebar,
} from '@/stores/ui'
import { isPasting, pasteRepos } from '@/composables/usePasteRepo'
import { isMac } from '@/lib/utils'

const { selected, clearSelection, selectAllVisible } = useLibrary()
const scrolled = ref(false)

function onScroll(e: Event) {
  scrolled.value = (e.target as HTMLElement).scrollTop > 4
}

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}

/* ───────── Pegar un repositorio (Ctrl/⌘ + V) ─────────
   En WebKitGTK el evento «paste» no siempre llega si no hay nada editable con foco, así que al
   pulsar Ctrl+V se enfoca un textarea invisible que lo recibe de forma fiable y se suelta enseguida. */
const pasteTrap = ref<HTMLTextAreaElement | null>(null)
let trapTimer: ReturnType<typeof setTimeout> | undefined
let trapPrev: HTMLElement | null = null

function armTrap() {
  const trap = pasteTrap.value
  if (!trap || isPasting() || document.activeElement === trap) return
  trapPrev = document.activeElement as HTMLElement | null
  trap.focus({ preventScroll: true })
  clearTimeout(trapTimer)
  trapTimer = setTimeout(releaseTrap, 600)
}
function releaseTrap() {
  clearTimeout(trapTimer)
  const trap = pasteTrap.value
  if (!trap || document.activeElement !== trap) return
  trap.blur()
  if (trapPrev && trapPrev !== document.body && trapPrev.isConnected) trapPrev.focus({ preventScroll: true })
  trapPrev = null
}

function onPaste(e: ClipboardEvent) {
  const target = e.target as HTMLElement | null
  const fromTrap = target === pasteTrap.value
  if (!fromTrap && isTyping(target)) return // pegando en un campo: comportamiento normal
  if (modalOpen.value || collectionModalOpen.value || githubModalOpen.value || settingsModalOpen.value || organizeModalOpen.value) return
  if (fromTrap) releaseTrap()
  e.preventDefault()
  if (isPasting()) return // ya hay uno en curso: no se lee el portapapeles ni se lanza otro proceso
  const text = e.clipboardData?.getData('text/plain') ?? ''
  if (!text.trim()) return
  void pasteRepos(text)
}

function onKey(e: KeyboardEvent) {
  const anyModal = modalOpen.value || collectionModalOpen.value || githubModalOpen.value || settingsModalOpen.value || organizeModalOpen.value
  const mod = isMac ? e.metaKey : e.ctrlKey
  if (mod && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    focusSearch()
  } else if (mod && e.key.toLowerCase() === 'b') {
    e.preventDefault()
    toggleSidebar()
  } else if (mod && e.key.toLowerCase() === 'n' && !anyModal) {
    e.preventDefault()
    openAdd()
  } else if (mod && e.key.toLowerCase() === 'g' && !anyModal) {
    e.preventDefault()
    openGithub()
  } else if (mod && e.key.toLowerCase() === 'v' && !anyModal && !isTyping(e.target)) {
    armTrap() // sin preventDefault: el pegado nativo llega al textarea y dispara «paste»
  } else if (mod && e.key.toLowerCase() === 'a' && !anyModal && !isTyping(e.target)) {
    e.preventDefault()
    selectAllVisible()
  } else if (e.key === 'Escape' && !anyModal && selected.value.length) {
    clearSelection()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('paste', onPaste)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('paste', onPaste)
  clearTimeout(trapTimer)
})
</script>

<template>
  <div class="flex h-full overflow-hidden bg-card">
    <Sidebar class="animate-fade-in" />

    <main class="flex min-w-0 flex-1 flex-col">
      <TopBar :elevated="scrolled" />
      <div class="min-h-0 flex-1 overflow-y-auto px-10 pb-32" @scroll.passive="onScroll">
        <PageHeader />
        <LinkGrid />
      </div>
    </main>

    <LinkModal />
    <CollectionModal />
    <GithubModal />
    <SettingsModal />
    <OrganizeModal />
    <SelectionDock />
    <ToastHost />
    <ContextMenu />

    <!-- Receptor invisible del pegado (ver armTrap) -->
    <textarea ref="pasteTrap" tabindex="-1" aria-hidden="true" class="pointer-events-none fixed left-[-9999px] top-0 size-px opacity-0" />
  </div>
</template>
