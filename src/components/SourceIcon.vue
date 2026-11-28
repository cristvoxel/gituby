<script setup lang="ts">
import Icon from './Icon.vue'

/**
 * Icono de la búsqueda de repositorios (botón del aside y cabecera del modal).
 * Es un símbolo genérico de control de versiones. Si prefieres el logotipo oficial de GitHub,
 * descárgalo de sus recursos de marca y sustituye aquí el <Icon> por tu <svg>: se actualizan
 * todos los lugares a la vez.
 */
withDefaults(defineProps<{ size?: number; stroke?: number }>(), { size: 18, stroke: 1.9 })
</script>

<template>
  <Icon name="git-branch" :size="size" :stroke="stroke" />
</template>
