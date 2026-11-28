<script lang="ts">
let counter = 0
</script>

<script setup lang="ts">
import { computed } from 'vue'
import type { ArtKind } from '@/types'

const props = withDefaults(defineProps<{ kind: ArtKind; tint?: string; seed?: number }>(), {
  tint: '#6366f1',
  seed: 0,
})

// Ids únicos por instancia para que los degradados no choquen entre cards
const uid = `ca${++counter}`

/* ─── Terminal ─── */
const TERMINALS = [
  ['$ python rename.py ./fotos', '→ leyendo EXIF…', '✓ 248 archivos listos'],
  ['$ ./backup-sync --incremental', '→ 1.204 archivos nuevos', '✓ respaldo completado'],
  ['$ cargo run --release', '→ compilando módulos…', '✓ build finalizado'],
]
const terminal = computed(() => TERMINALS[props.seed % TERMINALS.length])

/* ─── Tiles (cuadrícula de 7×4) ─── */
const TILE_COLORS = [
  '#f08fc7', '#d85fb3', '', '#ee40d0', '#e65a8a', '#f2a7c3', '#e0553f',
  '#e9969b', '#dc5aa8', '#f09bd0', '#f22fc9', '', '#e98d9f', '#f4b6c8',
  '#d95ab0', '#e87a91', '#f5c0e0', '', '#f2a0a0', '#f6c2d4', '#e9569a',
  '#ee8aa1', '#d92aa0', '', '#e975b0', '#f08fb4', '#f4a7cf', '#ec4899',
]
const tiles = computed(() =>
  TILE_COLORS.map((fill, i) => ({
    fill,
    x: 74 + (i % 7) * 37,
    y: 30 + Math.floor(i / 7) * 37,
    twinkle: i % 5 === 0,
    delay: `${i * 140}ms`,
  })).filter((t) => t.fill),
)

/* ─── App: alturas de las barras ─── */
const BARS = [22, 36, 26, 50, 38, 74, 46, 40, 30]
</script>

<template>
  <svg
    viewBox="0 0 400 200"
    preserveAspectRatio="xMidYMid slice"
    class="block h-full w-full"
    aria-hidden="true"
  >
    <!-- ═════════ Blender · cubo ═════════ -->
    <template v-if="kind === 'cube'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fdf0dc" />
          <stop offset="1" stop-color="#fbe3c4" />
        </linearGradient>
        <radialGradient :id="`${uid}-ball`" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stop-color="#fde3c8" />
          <stop offset="1" stop-color="#e59a5c" />
        </radialGradient>
        <linearGradient :id="`${uid}-fade`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fdf0dc" stop-opacity="1" />
          <stop offset="1" stop-color="#fdf0dc" stop-opacity="0" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g stroke="#f0b98a" stroke-opacity="0.65" stroke-width="1.2" fill="none">
        <path d="M-40 200 L176 104 M20 200 L184 104 M80 200 L192 104 M140 200 L200 104 M200 200 L200 104 M260 200 L208 104 M320 200 L216 104 M380 200 L224 104 M440 200 L232 104" />
        <path d="M0 116 H400 M0 128 H400 M0 142 H400 M0 160 H400 M0 182 H400" />
      </g>
      <rect y="96" width="400" height="30" :fill="`url(#${uid}-fade)`" />
      <ellipse cx="200" cy="150" rx="54" ry="9" fill="#a9845f" opacity="0.28" />
      <g class="animate-float svg-box">
        <path d="M200 50 L240 72 L200 94 L160 72Z" fill="#f8cfae" />
        <path d="M160 72 L200 94 V146 L160 122Z" fill="#dc7a38" />
        <path d="M200 94 L240 72 V122 L200 146Z" fill="#8a4a24" />
        <circle cx="200" cy="46" r="3.2" fill="#f08a2e" />
      </g>
      <g class="animate-float-slow svg-box" style="animation-delay: -2s">
        <circle cx="298" cy="128" r="18" :fill="`url(#${uid}-ball)`" />
      </g>
      <g stroke-width="2.2" stroke-linecap="round" fill="none">
        <path d="M66 132 V104" stroke="#34c26b" />
        <path d="M66 132 L92 140" stroke="#ef4b43" />
        <path d="M66 132 L80 148" stroke="#3b82f6" />
      </g>
    </template>

    <!-- ═════════ Blender · nodos ═════════ -->
    <template v-else-if="kind === 'nodes'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fdeadd" />
          <stop offset="1" stop-color="#fbd9c8" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g fill="none" stroke="#e9714b" stroke-width="2.2" stroke-linecap="round">
        <path d="M150 84 C 185 84, 112 142, 142 142" class="animate-dash" stroke-dasharray="6 6" />
        <path d="M242 142 C 262 142, 232 74, 262 74" class="animate-dash" stroke-dasharray="6 6" />
      </g>
      <g class="animate-float-slow svg-box">
        <rect x="60" y="56" width="92" height="54" rx="7" fill="#fff6f1" stroke="#f0b9a4" />
        <rect x="70" y="67" width="50" height="5" rx="2.5" fill="#f2a98d" />
        <rect x="70" y="79" width="36" height="4" rx="2" fill="#f6cdbd" />
        <rect x="70" y="89" width="46" height="4" rx="2" fill="#f6cdbd" />
        <circle cx="152" cy="84" r="3.6" fill="#e9714b" />
        <circle cx="60" cy="96" r="3.6" fill="#e9714b" />
      </g>
      <g class="animate-float svg-box" style="animation-delay: -3s">
        <rect x="136" y="116" width="106" height="58" rx="7" fill="#fff6f1" stroke="#f0b9a4" />
        <path d="M136 123 a7 7 0 0 1 7 -7 h92 a7 7 0 0 1 7 7 v10 h-106Z" fill="#8a4326" />
        <rect x="146" y="144" width="60" height="4" rx="2" fill="#f2a98d" />
        <rect x="146" y="154" width="74" height="4" rx="2" fill="#f6cdbd" />
        <circle cx="136" cy="142" r="3.6" fill="#e9714b" />
        <circle cx="242" cy="142" r="3.6" fill="#e9714b" />
      </g>
      <g class="animate-float-slow svg-box" style="animation-delay: -5s">
        <rect x="262" y="50" width="94" height="52" rx="7" fill="#fff6f1" stroke="#f0b9a4" />
        <path d="M262 57 a7 7 0 0 1 7 -7 h80 a7 7 0 0 1 7 7 v9 h-94Z" fill="#e0643a" />
        <rect x="272" y="76" width="52" height="4" rx="2" fill="#f2a98d" />
        <rect x="272" y="86" width="64" height="4" rx="2" fill="#f6cdbd" />
        <circle cx="262" cy="74" r="3.6" fill="#e9714b" />
      </g>
    </template>

    <!-- ═════════ Scripts · terminal ═════════ -->
    <template v-else-if="kind === 'terminal'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#c8f6ee" />
          <stop offset="1" stop-color="#b9edf0" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g class="animate-float-slow svg-box">
        <rect x="82" y="26" width="236" height="150" rx="13" fill="#10281f" />
        <path d="M82 39 a13 13 0 0 1 13 -13 h210 a13 13 0 0 1 13 13 v4 h-236Z" fill="#1a3b31" />
        <circle cx="97" cy="35" r="3" fill="#ff6159" />
        <circle cx="108" cy="35" r="3" fill="#ffbd2e" />
        <circle cx="119" cy="35" r="3" fill="#28c941" />
        <g class="font-mono" font-size="10.5">
          <text x="98" y="68" fill="#e8fff8">{{ terminal[0] }}</text>
          <text x="98" y="88" fill="#5eead4">{{ terminal[1] }}</text>
          <text x="98" y="108" fill="#34d399">{{ terminal[2] }}</text>
          <text x="98" y="132" fill="#e8fff8">$</text>
        </g>
        <rect x="108" y="123" width="7" height="12" rx="1" fill="#34d399" class="animate-blink" />
      </g>
    </template>

    <!-- ═════════ Apps · ventana con gráfico ═════════ -->
    <template v-else-if="kind === 'app'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#e6e9ff" />
          <stop offset="1" stop-color="#d9d0fa" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g class="animate-float-slow svg-box">
        <rect x="68" y="22" width="264" height="158" rx="11" fill="#f8f9ff" stroke="#c6caf2" />
        <path d="M68 33 a11 11 0 0 1 11 -11 h48 v158 h-48 a11 11 0 0 1 -11 -11Z" fill="#eceefe" />
        <rect x="80" y="42" width="34" height="7" rx="3.5" fill="#3b4ee0" />
        <rect x="80" y="58" width="26" height="6" rx="3" fill="#c3c8ee" />
        <rect x="80" y="72" width="30" height="6" rx="3" fill="#c3c8ee" />
        <rect x="142" y="38" width="70" height="9" rx="4.5" fill="#1e2a78" />
        <rect x="142" y="54" width="110" height="5" rx="2.5" fill="#c3c8ee" />
        <g fill="#eef0ff" stroke="#aab2ee">
          <rect x="142" y="72" width="54" height="26" rx="5" />
          <rect x="203" y="72" width="54" height="26" rx="5" />
          <rect x="264" y="72" width="54" height="26" rx="5" />
        </g>
        <g fill="#3b4ee0">
          <rect x="149" y="80" width="26" height="4" rx="2" />
          <rect x="210" y="80" width="26" height="4" rx="2" />
          <rect x="271" y="80" width="26" height="4" rx="2" />
        </g>
        <g fill="#aab2ee">
          <rect x="149" y="89" width="38" height="3" rx="1.5" />
          <rect x="210" y="89" width="38" height="3" rx="1.5" />
          <rect x="271" y="89" width="38" height="3" rx="1.5" />
        </g>
        <g>
          <rect
            v-for="(h, i) in BARS"
            :key="i"
            :x="142 + i * 19.6"
            :y="170 - h"
            width="12"
            :height="h"
            rx="3"
            :fill="i === 5 ? '#2f3fd1' : '#a9b2f0'"
            class="svg-bottom animate-bar transition-transform duration-500 group-hover/card:scale-y-[1.12]"
            :style="{ animationDelay: `${i * 70}ms` }"
          />
        </g>
      </g>
    </template>

    <!-- ═════════ Assets · tiles ═════════ -->
    <template v-else-if="kind === 'tiles'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fde3e6" />
          <stop offset="1" stop-color="#fbcfd8" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g>
        <rect
          v-for="(t, i) in tiles"
          :key="i"
          :x="t.x"
          :y="t.y"
          width="30"
          height="30"
          rx="4"
          :fill="t.fill"
          class="svg-box transition-transform duration-500 group-hover/card:scale-[0.9]"
          :class="t.twinkle ? 'animate-twinkle' : ''"
          :style="{ animationDelay: t.delay }"
        />
      </g>
    </template>

    <!-- ═════════ Assets · colinas HDRI ═════════ -->
    <template v-else-if="kind === 'hills'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fde6dc" />
          <stop offset="1" stop-color="#fbcdcd" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g class="animate-float-slow svg-box">
        <circle cx="292" cy="68" r="36" fill="#fbb4bd" />
        <circle cx="292" cy="68" r="22" fill="#fff1ee" />
      </g>
      <g fill="none" stroke="#e46d86" stroke-width="2" stroke-linecap="round" opacity="0.8">
        <path d="M118 52 q5 -6 10 0 q5 -6 10 0" />
        <path d="M150 74 q4 -5 8 0 q4 -5 8 0" />
      </g>
      <path d="M0 132 C 70 96, 140 112, 210 134 S 340 120, 400 100 V200 H0Z" fill="#ea9aa6" />
      <path d="M0 160 C 80 126, 170 134, 250 156 S 360 150, 400 138 V200 H0Z" fill="#d92f4d" />
      <path d="M0 186 C 90 166, 190 172, 270 184 S 360 184, 400 176 V200 H0Z" fill="#7d2036" />
    </template>

    <!-- ═════════ Juegos ═════════ -->
    <template v-else-if="kind === 'game'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#efd9fb" />
          <stop offset="1" stop-color="#fbd2ec" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g fill="#ffffff" opacity="0.85" class="animate-drift">
        <ellipse cx="108" cy="52" rx="34" ry="12" />
        <ellipse cx="128" cy="44" rx="22" ry="12" />
      </g>
      <g fill="#ffffff" opacity="0.7" class="animate-drift" style="animation-delay: -6s">
        <ellipse cx="300" cy="36" rx="28" ry="10" />
        <ellipse cx="316" cy="30" rx="18" ry="10" />
      </g>
      <g>
        <g v-for="(x, i) in [150, 200, 250]" :key="x" class="animate-float" :style="{ animationDelay: `${-i * 0.8}s` }">
          <circle :cx="x" cy="98" r="14" fill="#f59e0b" />
          <circle :cx="x" cy="98" r="8.5" fill="none" stroke="#fde68a" stroke-width="2.4" />
        </g>
      </g>
      <g>
        <rect v-for="i in 9" :key="i" :x="(i - 1) * 46 - 12" y="160" width="42" height="44" rx="6" :fill="i % 2 ? '#b377f5' : '#a35ff0'" />
        <rect v-for="i in 9" :key="'t' + i" :x="(i - 1) * 46 - 12" y="160" width="42" height="9" rx="4" fill="#d3a8fb" />
      </g>
      <rect x="86" y="126" width="22" height="22" rx="5" fill="#6d28d9" class="animate-float svg-box" />
    </template>

    <!-- ═════════ Web ═════════ -->
    <template v-else-if="kind === 'web'">
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#dcf2fc" />
          <stop offset="1" stop-color="#c8e4f6" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g class="animate-float-slow svg-box">
        <rect x="60" y="28" width="280" height="142" rx="11" fill="#f6fbff" stroke="#b6d8ec" />
        <path d="M60 39 a11 11 0 0 1 11 -11 h258 a11 11 0 0 1 11 11 v10 h-280Z" fill="#e3f1fa" />
        <circle cx="74" cy="38" r="3" fill="#ff6159" />
        <circle cx="85" cy="38" r="3" fill="#ffbd2e" />
        <circle cx="96" cy="38" r="3" fill="#28c941" />
        <rect x="76" y="64" width="82" height="9" rx="4.5" fill="#143b4a" />
        <rect x="76" y="80" width="66" height="5" rx="2.5" fill="#9cc3d8" />
        <rect x="76" y="91" width="74" height="5" rx="2.5" fill="#9cc3d8" />
        <rect x="190" y="58" width="132" height="56" rx="8" fill="#2b8aa8" />
        <circle cx="236" cy="82" r="13" fill="#e9f7fc" opacity="0.9" />
        <path d="M190 114 l36 -22 l26 14 l30 -18 l40 22 v4 a8 8 0 0 1 -8 8 h-116 a8 8 0 0 1 -8 -8Z" fill="#1f6f8c" />
        <rect x="76" y="136" width="246" height="5" rx="2.5" fill="#bfe3d0" />
        <rect x="76" y="136" width="122" height="5" rx="2.5" fill="#34c759" />
        <circle
          cx="198"
          cy="138.5"
          r="7.5"
          fill="#ffffff"
          stroke="#34c759"
          stroke-width="2.4"
          class="transition-transform duration-700 ease-out-expo group-hover/card:translate-x-[52px]"
        />
      </g>
    </template>

    <!-- ═════════ Genérica (colecciones nuevas) ═════════ -->
    <template v-else>
      <defs>
        <linearGradient :id="`${uid}-bg`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="1" :stop-color="tint" stop-opacity="0.22" />
        </linearGradient>
      </defs>
      <rect width="400" height="200" fill="#f7f7fb" />
      <rect width="400" height="200" :fill="`url(#${uid}-bg)`" />
      <g class="animate-float-slow svg-box">
        <circle cx="132" cy="112" r="48" :fill="tint" fill-opacity="0.28" />
      </g>
      <g class="animate-float svg-box" style="animation-delay: -2s">
        <rect x="186" y="46" width="124" height="92" rx="24" :fill="tint" fill-opacity="0.5" transform="rotate(8 248 92)" />
      </g>
      <g class="animate-orbit svg-box">
        <circle cx="296" cy="146" r="24" :fill="tint" fill-opacity="0.85" />
        <circle cx="288" cy="138" r="7" fill="#ffffff" fill-opacity="0.55" />
      </g>
    </template>
  </svg>
</template>
