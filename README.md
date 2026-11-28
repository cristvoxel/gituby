<div>
  <h1>Gituby</h1>
  <p>Gituby es un baúl de enlaces de escritorio pensado para mantener tus repositorios Git organizados y siempre a mano.
Cada repositorio se guarda como una tarjeta con su información y se abre en tu navegador con un clic. Puedes agrupar enlaces en colecciones, marcar favoritos, filtrar y buscar sin depender de una cuenta o de un servicio externo.</p>
  <p>
    <img src="https://img.shields.io/badge/Vue-3-42b883?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3">
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
    <img src="https://img.shields.io/badge/Tauri-2-24c8db?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2">
  </p>
  <img src="docs/assets/gituby-banner.png" alt="Gituby — baúl de enlaces de escritorio" width="100%">

</div>

---

### Requisitos

- Node.js 20 o superior.
- Rust estable.
- Dependencias de sistema necesarias para Tauri.

### Instalación

Instala las dependencias:

```bash
npm install
```

### Desarrollo de escritorio

Genera los iconos de Tauri a partir del icono de la aplicación. Este paso solo es necesario la primera vez o cuando cambies el icono:

```bash
npm run tauri icon app-icon.png
```

Inicia la aplicación de escritorio:

```bash
npm run tauri dev
```

Genera el instalador de escritorio:

```bash
npm run tauri build
```
---

### Desarrollo de web

Para ejecutar únicamente la interfaz en el navegador:

```bash
npm run dev
```

## Atajos de teclado

| Atajo | Acción |
|:--|:--|
| `Ctrl / ⌘ + K` | Enfocar el buscador |
| `Ctrl / ⌘ + N` | Añadir repositorio |
| `Ctrl / ⌘ + G` | Buscar repositorios en GitHub y añadirlos |
| `Ctrl / ⌘ + V` | Pegar un enlace de GitHub o GitLab y crear una tarjeta en la colección activa |
| `Ctrl / ⌘ + Enter` | Guardar dentro del modal |
| `Ctrl / ⌘ + clic` | Seleccionar tarjetas |
| `Ctrl / ⌘ + A` | Seleccionar todos los elementos visibles |
| Clic derecho | Abrir el menú contextual de una tarjeta o colección |
| `Esc` | Cerrar modal, menú o selección |


## Notas de funcionamiento

- La aplicación comienza con la biblioteca vacía, no incluye colecciones ni repositorios de demostración.
- Al añadir un enlace, Gituby intenta obtener el título, la descripción y la imagen `og:image` mediante el plugin HTTP de Tauri, evitando las restricciones CORS del navegador.
- En el modo de desarrollo web, la lectura de metadatos puede verse limitada por CORS. En ese caso, la interfaz permite introducir la información manualmente.
- Se respeta la preferencia del sistema `prefers-reduced-motion`.

---

<div align="center">
  <strong>Gituby</strong><br>
  Tu biblioteca de repositorios, en tu equipo.
</div>
